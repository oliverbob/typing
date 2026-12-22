document.addEventListener('DOMContentLoaded', () => {
    const textDisplayEl = document.getElementById('text-display');
    const inputFieldEl = document.getElementById('input-field');
    const adminHeader = document.querySelector('.admin-header');
    const wpmEl = document.getElementById('wpm');
    const accuracyEl = document.getElementById('accuracy');
    const lessonTitleEl = document.getElementById('lesson-title');
    const lessonTargetsEl = document.getElementById('lesson-targets');
    const restartBtn = document.getElementById('restart-btn');
    const resultsModal = document.getElementById('results-modal');
    const resultsSummaryEl = document.getElementById('results-summary');
    const resultsMessageEl = document.getElementById('results-message');
    const tryAgainBtn = document.getElementById('try-again-btn');
    const nextLessonBtn = document.getElementById('next-lesson-btn');
    const tryHardBtn = document.getElementById('try-hard-btn');
    const hourHand = document.getElementById('hour-hand');
    const minuteHand = document.getElementById('minute-hand');
    const secondHand = document.getElementById('second-hand');
    const progressPieChartEl = document.getElementById('progress-pie-chart');
    const progressPieTextEl = document.getElementById('progress-pie-text');
    const toastNotification = document.getElementById('toast-notification');
    const toastIcon = document.getElementById('toast-icon');
    const toastMessage = document.getElementById('toast-message');

    // --- v2 additions: progress widget, coach, user ---
    const coachBtn = document.getElementById('coach-btn');
    const coachModal = document.getElementById('coach-modal');
    const coachResponseEl = document.getElementById('coach-response');
    const coachMetaEl = document.getElementById('coach-meta');
    const coachCloseBtn = document.getElementById('coach-close-btn');
    const userModal = document.getElementById('user-modal');
    const authUsername = document.getElementById('auth-username');
    const authPassword = document.getElementById('auth-password');
    const authError = document.getElementById('auth-error');
    const authTitle = document.getElementById('auth-title');
    const authSub = document.getElementById('auth-sub');
    const authLoginBtn = document.getElementById('auth-login-btn');
    const authRegisterBtn = document.getElementById('auth-register-btn');
    const authGuestBtn = document.getElementById('auth-guest-btn');
    const userBadge = document.getElementById('user-badge');
    const userBadgeName = document.getElementById('user-badge-name');
    const pwStreak = document.getElementById('pw-streak');
    const pwBest = document.getElementById('pw-best');
    const pwPassed = document.getElementById('pw-passed');
    const pwTime = document.getElementById('pw-time');
    const historyTab = document.getElementById('history-tab');
    const historyDrawer = document.getElementById('history-drawer');
    const historyClose = document.getElementById('history-close');
    const historyList = document.getElementById('history-list');
    const historyLevelName = document.getElementById('history-level-name');
    const historyLevelIcon = document.getElementById('history-level-icon');
    const challengeBtn = document.getElementById('challenge-btn');
    const levelNameEl = document.getElementById('level-name');
    const levelIconEl = document.getElementById('level-icon');
    const levelNextEl = document.getElementById('level-next');
    let lastLevelName = null;

    // --- Fun pack state ---
    let comboCount = 0;
    let prevInputLen = 0;
    let maxCombo = 0;
    let challengesWon = 0;
    const comboDisplayEl = document.getElementById('combo-display');
    const comboCountEl = document.getElementById('combo-count');
    const resultsStarsEl = document.getElementById('results-stars');
    const resultsTitleEl = document.getElementById('results-title');
    const badgesModal = document.getElementById('badges-modal');
    const badgesGrid = document.getElementById('badges-grid');

    // API base: same-origin when served over http(s) (e.g. by server.py or a
    // web server); fall back to the local dev server when opened as a file.
    const API_BASE = (location.protocol === 'http:' || location.protocol === 'https:') ? '' : 'http://127.0.0.1:7788';
    let apiAvailable = true;
    let sessionStartMs = null;

    let state = { currentLessonIndex: 0, text: "", input: "", startTime: null, isTestRunning: false, activeLesson: null, justFinished: false };
    let hintUsed = false;
    let isGamePaused = false;
    let audioContext;
    let isAudioInitialized = false;
    let toastTimeout;
    // Real key-press samples (sliced from a multi-key typing recording).
    const KEY_SOUND_COUNT = 10;
    let keyBuffers = [];
    let soundsLoading = false;

    async function loadKeySounds() {
        if (soundsLoading || keyBuffers.length) return;
        soundsLoading = true;
        try {
            if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
            const loaded = await Promise.all(
                Array.from({ length: KEY_SOUND_COUNT }, (_, i) =>
                    fetch(`sounds/key_${i}.wav`)
                        .then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); })
                        .then(buf => audioContext.decodeAudioData(buf))
                )
            );
            keyBuffers = loaded;
            console.log(`Loaded ${keyBuffers.length} key sound samples.`);
        } catch (e) {
            console.warn('Key sound samples unavailable, using beep fallback:', e.message);
        } finally {
            soundsLoading = false;
        }
    }

    function showToast(message, type = 'success') {
        if (!toastNotification) return;
        clearTimeout(toastTimeout);
        toastMessage.textContent = message;
        toastNotification.className = '';
        toastIcon.className = '';
        toastNotification.classList.add(type);
        toastIcon.classList.add('fas', type === 'success' ? 'fa-check-circle' : 'fa-exclamation-triangle', type);
        toastNotification.classList.add('show');
        toastTimeout = setTimeout(() => { toastNotification.classList.remove('show'); }, 4000);
    }

    function initAudioContext() {
        try {
            if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
            if (audioContext.state === 'suspended') audioContext.resume();
            isAudioInitialized = true;
            loadKeySounds();
        } catch (e) { console.warn('Could not initialize audio context:', e); }
    }
    function playKeySound(keyType = 'normal') {
        if (!isAudioInitialized) initAudioContext();
        if (!audioContext) return;
        // Preferred: real key-press samples from typing_sound.mp3
        if (keyBuffers.length) {
            try {
                const src = audioContext.createBufferSource();
                src.buffer = keyBuffers[Math.floor(Math.random() * keyBuffers.length)];
                src.playbackRate.value = 0.92 + Math.random() * 0.16; // subtle variation
                const gainNode = audioContext.createGain();
                let vol = 0.55;
                if (keyType === 'backspace') vol = 0.65;
                else if (keyType === 'enter') vol = 0.6;
                else if (keyType === 'space') vol = 0.5;
                gainNode.gain.value = vol;
                src.connect(gainNode);
                gainNode.connect(audioContext.destination);
                src.start();
                src.onended = () => { src.disconnect(); gainNode.disconnect(); };
                return;
            } catch (e) { /* fall through to beep */ }
        }
        // Fallback: synthesized beep (original behavior)
        try {
            const oscillator = audioContext.createOscillator();
            const gainNode = audioContext.createGain();
            oscillator.connect(gainNode);
            gainNode.connect(audioContext.destination);
            let freq = 800, dur = 0.08, vol = 0.12;
            switch(keyType) {
                case 'backspace': freq = 350; dur = 0.12; vol = 0.2; break;
                case 'space': freq = 250; dur = 0.08; vol = 0.1; break;
                case 'enter': freq = 500; dur = 0.15; vol = 0.18; break;
                case 'letter': freq = 750 + Math.random() * 200; dur = 0.06; vol = 0.12; break;
            }
            oscillator.frequency.setValueAtTime(freq, audioContext.currentTime);
            oscillator.type = 'square';
            const now = audioContext.currentTime;
            gainNode.gain.setValueAtTime(0, now);
            gainNode.gain.linearRampToValueAtTime(vol, now + 0.01);
            gainNode.gain.exponentialRampToValueAtTime(0.001, now + dur);
            oscillator.start(now);
            oscillator.stop(now + dur);
            oscillator.onended = () => { oscillator.disconnect(); gainNode.disconnect(); };
        } catch (e) { console.warn('Error playing key sound:', e); }
    }

    // ---- Soft error buzz for wrong keystrokes ----
    function playErrorSound() {
        if (!isAudioInitialized) initAudioContext();
        if (!audioContext) return;
        try {
            const t = audioContext.currentTime;
            const osc = audioContext.createOscillator();
            const gain = audioContext.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(180, t);
            osc.frequency.exponentialRampToValueAtTime(120, t + 0.09);
            gain.gain.setValueAtTime(0, t);
            gain.gain.linearRampToValueAtTime(0.09, t + 0.008);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
            osc.connect(gain); gain.connect(audioContext.destination);
            osc.start(t); osc.stop(t + 0.12);
            osc.onended = () => { osc.disconnect(); gain.disconnect(); };
        } catch (e) { /* ignore audio errors */ }
    }

    // ---- Celebratory sound effects (Web Audio, gated by the sound toggle) ----
    function playTone(freq, when, dur, vol = 0.16, type = 'triangle') {
        if (!audioContext) return;
        const t = audioContext.currentTime + when;
        const osc = audioContext.createOscillator();
        const gain = audioContext.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(vol, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(gain); gain.connect(audioContext.destination);
        osc.start(t); osc.stop(t + dur + 0.02);
        osc.onended = () => { osc.disconnect(); gain.disconnect(); };
    }
    function sfxEnabled() { return buddyVoiceOn; }
    function playSuccessSound() {
        if (!sfxEnabled()) return;
        if (!isAudioInitialized) initAudioContext();
        [523.25, 659.25, 783.99, 1046.50].forEach((f, i) => playTone(f, i * 0.09, 0.25, 0.15));
    }
    function playFailSound() {
        if (!sfxEnabled()) return;
        if (!isAudioInitialized) initAudioContext();
        playTone(392, 0, 0.18, 0.11, 'sine');
        playTone(311, 0.14, 0.28, 0.11, 'sine');
    }
    function playBadgeSound() {
        if (!sfxEnabled()) return;
        if (!isAudioInitialized) initAudioContext();
        [659.25, 830.61, 987.77, 1318.51].forEach((f, i) => playTone(f, i * 0.06, 0.2, 0.12, 'sine'));
    }
    function playSuperStarSound() {
        if (!sfxEnabled()) return;
        if (!isAudioInitialized) initAudioContext();
        const notes = [523.25, 659.25, 783.99, 1046.50, 1318.51];
        notes.forEach((f, i) => playTone(f, i * 0.1, 0.35, 0.15));
        notes.forEach((f, i) => playTone(f * 2, i * 0.1 + 0.02, 0.18, 0.05, 'sine'));
    }

    const lessons = [
        { "title": "Mission 1: Home Row March", "quest": "Roary the lion needs to cross the savanna! Help him practice his first steps on the home row — asdf and jkl;. Take it slow, friend.", "text": "asdf jkl; asdf jkl; sad dad; a fall; ask a fad;", "targetWpm": 12, "targetAcc": 88 },
        { "title": "Mission 2: Easy Jungle Sentences", "quest": "Bo the warthog dropped his snack words all over the trail! Help him with these tiny, easy sentences.", "text": "The cat is big. The dog is big. I see a fox. A log is on a hill.", "targetWpm": 15, "targetAcc": 93 },
        { "title": "Mission 3: Cheetah Speed Run", "quest": "Race the cheetah! Can you type as fast as the fastest land animal on the plains? Zoom, zoom!", "text": "The ability to type quickly and accurately is a valuable asset in today's digital world.", "targetWpm": 81, "targetAcc": 99 },
        { "title": "Mission 4: Lily Pad Leaps", "quest": "Hop across the lily pads without sinking! Keep those paws bouncing on the home row.", "text": "fall saves flask; half as safe; a dark badge; glad lads; asks a fad; a sad dash;", "targetWpm": 45, "targetAcc": 98 },
        { "title": "Mission 5: High Branch Reach", "quest": "The juiciest fruit grows on the high branches! Stretch your fingers up to the top row and pick it all.", "text": "The quiet typist wrote precise words above the home row, keeping every finger in place.", "targetWpm": 52, "targetAcc": 98 },
        { "title": "Mission 6: Jungle Code Crackers", "quest": "Decode the meerkats' secret message! Numbers and symbols are the tricky codes of the jungle.", "text": "Call 555-0198 before 9:30 AM on Jan 3, 2026 - order #42 costs $18.75 (not $81.75!).", "targetWpm": 45, "targetAcc": 95 },
        { "title": "Mission 7: Parrot Punctuation", "quest": "Pearl the parrot repeats everything but forgets the punctuation! Add the commas, quotes and question marks to her stories.", "text": "\"Where are you going?\" she asked. \"I'm fine,\" he said, slowly, with a small, tired smile.", "targetWpm": 52, "targetAcc": 96 },
        { "title": "Mission 8: The Great Jungle Race", "quest": "The whole jungle is watching the final race! Type with speed AND accuracy to win the golden banana. Roar some style!", "text": "Great typists blend speed with accuracy: steady rhythm, light touch, eyes on the text, and zero panic when a slip occurs.", "targetWpm": 67, "targetAcc": 99 }
    ];

    function startLesson(lesson) {
        state.activeLesson = lesson;
        state.text = lessonTextFor(lesson, state.currentLessonIndex);
        state.input = "";
        state.startTime = null;
        state.isTestRunning = false;
        sessionStartMs = null;
        comboCount = 0; prevInputLen = 0;
        lastWpmMilestone = 0; accWarned = false;
        if (comboDisplayEl) comboDisplayEl.classList.add('hidden');
        lessonTitleEl.textContent = lesson.title;
        const eff = effectiveTargets(lesson);
        lessonTargetsEl.innerHTML = `Targets: <b>${eff.wpm} WPM</b> | <b>${eff.acc}% ACC</b>`;
        wpmEl.textContent = "0";
        accuracyEl.textContent = "100";
        inputFieldEl.value = "";
        inputFieldEl.classList.remove('hidden');
        inputFieldEl.focus();
        restartBtn.textContent = lesson.isChallenge ? "Restart Challenge" : "Restart Mission";
        renderText();
        resultsModal.classList.add('hidden');
        updateProgressPie(0);
        startRace(lesson);
    }

    function loadLesson(lessonIndex) {
        state.currentLessonIndex = lessonIndex;
        if (lessonIndex >= lessons.length) {
            state.activeLesson = null;
            hideRace();
            lessonTitleEl.textContent = "Course Complete!";
            textDisplayEl.innerHTML = "Congratulations! You have finished all lessons.";
            lessonTargetsEl.innerHTML = "";
            inputFieldEl.blur();
            inputFieldEl.classList.add('hidden');
            restartBtn.textContent = "Start Over";
            resultsModal.classList.add('hidden');
            return;
        }
        startLesson(lessons[lessonIndex]);
    }

    function renderText() {
        const textChars = state.text.split('');
        const inputChars = state.input.split('');
        const htmlElements = [];
        function escapeHtml(char) { if (char === '<') return '&lt;'; if (char === '>') return '&gt;'; if (char === '&') return '&amp;'; return char; }
        let hintFrom = -1, hintTo = -1;
        if (hintUsed && state.input.length < state.text.length) {
            hintFrom = state.input.length;
            hintTo = state.text.indexOf(' ', hintFrom);
            if (hintTo === -1) hintTo = state.text.length;
        }
        textChars.forEach((char, index) => {
            if (index === inputChars.length) htmlElements.push('<span class="cursor"></span>');
            let className = (index < inputChars.length) ? (inputChars[index] === char ? 'correct' : 'incorrect') : '';
            let styleAttr = '';
            if (inputChars[index] === char && char !== ' ') styleAttr = ` style="color:hsl(${(index * 25) % 360}, 90%, 65%)"`;
            if (index >= hintFrom && index < hintTo) className += ' hint-glow';
            htmlElements.push(`<span class="${className}"${styleAttr}>${escapeHtml(char)}</span>`);
        });
        if (inputChars.length === textChars.length && !textDisplayEl.querySelector('.cursor')) htmlElements.push('<span class="cursor"></span>');
        textDisplayEl.innerHTML = htmlElements.join('');
    }

    function handleInput() {
        if (!state.isTestRunning && inputFieldEl.value.length > 0) { state.isTestRunning = true; state.justFinished = false; state.startTime = new Date(); sessionStartMs = Date.now(); comboCount = 0; prevInputLen = 0; liveSessionReset(); try { liveHudShow(true); } catch (e) {} }
        const al0 = state.activeLesson;
        if (al0 && al0.pit) {
            const v0 = inputFieldEl.value;
            for (let i = 0; i < v0.length; i++) {
                if (v0[i] !== state.text[i]) { pitFall(i); return; }
            }
        }
        const newVal = inputFieldEl.value;
        if (newVal.length === 0) hintUsed = false;
        state.input = newVal; renderText(); updateStats();
        updatePlayerRunner();
        // Combo tracking: consecutive correct keystrokes
        if (newVal.length > prevInputLen) {
            const idx = prevInputLen;
            if (newVal[idx] === state.text[idx]) {
                try { liveEarnKeystroke(null); } catch (e) {}
                comboCount++;
                if (comboCount > maxCombo) maxCombo = comboCount;
                updateComboDisplay();
                if (comboCount % 10 === 0) comboMilestone();
            } else {
                comboCount = 0;
                updateComboDisplay();
                if (state.isTestRunning) tomReact('typo');
            }
        } else if (newVal.length < prevInputLen) {
            // Backspace: praise only when removing a character that was wrong.
            const removedIdx = newVal.length;
            if (state.isTestRunning && removedIdx < state.text.length && state.input[removedIdx] !== state.text[removedIdx]) {
                tomReact('fixed');
            }
        }
        prevInputLen = newVal.length;
        if (state.text.length > 0) updateProgressPie((state.input.length / state.text.length) * 100);
        if (state.input.length >= state.text.length) {
            if (testState && testState.kind === 'page' && testState.page < testState.pages) {
                testState.page++;
                showToast('📄 Page ' + testState.page + ' of ' + testState.pages, 'success');
                loadTestText(false);
                return;
            }
            state.isTestRunning = false; state.justFinished = true; inputFieldEl.blur(); showResults();
        }
    }

    // ---- Pit mode: cross the pits, wrong letter = fall ----
    const pitState = { active: false, lives: 3, crossings: 0, total: 0, lesson: null };
    const pitHud = document.createElement('div');
    pitHud.id = 'pit-hud';
    pitHud.className = 'hidden';
    textDisplayEl.parentNode.insertBefore(pitHud, textDisplayEl);
    function pitRender() {
        pitHud.innerHTML = `<span class="pit-lives">${'🌉'.repeat(pitState.lives)}${'💀'.repeat(3 - pitState.lives)}</span>` +
            `<span class="pit-score">Pits crossed: ${pitState.crossings}/${pitState.total}</span>`;
    }
    function pitStart() {
        const words = Array.from({ length: 10 }, (_, i) => pick(PIT_WORDS));
        const sentences = [];
        for (let i = 0; i < 5; i++) sentences.push(words.slice(i * 2, i * 2 + 2).join(' ') + '.');
        const text = sentences.join(' ');
        pitState.active = true; pitState.lives = 3; pitState.crossings = 0;
        pitState.total = sentences.length;
        pitState.lesson = {
            title: '🌋 Pit Run', quest: '', text: text,
            targetWpm: 1000, targetAcc: 100, isChallenge: true, pit: true,
        };
        pitRender();
        pitHud.classList.remove('hidden');
        startLesson(pitState.lesson);
    }
    function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
    const PIT_WORDS = ['jump','leap','rock','vine','fire','lava','bridge','swing','fast','bold','swift','tiger','jungle','climb','dash','hop','splash','leaf','tree','root','mud','stone','grip','rope','edge','fall','deep','high','quick','brave'];
    function pitFall(idx) {
        // A wrong letter crumbles a bridge: block input, shake, cost a life.
        pitState.lives--;
        playFailSound();
        pitHud.classList.add('shake');
        setTimeout(() => pitHud.classList.remove('shake'), 350);
        // Roll back the bad keystroke.
        inputFieldEl.value = inputFieldEl.value.slice(0, idx);
        state.input = inputFieldEl.value;
        prevInputLen = state.input.length;
        renderText();
        pitRender();
        gemmaSpeak(pick(["Whoa!", "Careful!", "Bridge gone!"]), { duration: 2500 });
        if (pitState.lives <= 0) {
            state.isTestRunning = false;
            inputFieldEl.blur();
            setTimeout(showResults, 350);
        }
    }
    function pitWin() {
        pitState.active = false;
        playSuperStarSound();
        resultsMessageEl.textContent = pitState.lives === 3
            ? `You crossed all ${pitState.total} pits without a single fall! Legendary! 🏆`
            : `You crossed all ${pitState.total} pits with ${pitState.lives} bridge${pitState.lives === 1 ? '' : 's'} to spare! 🏆`;
        resultsMessageEl.className = 'pass';
    }

    // ---- Tom's pet: practice XP grows it through stages ----
    const PET_STAGES = [
        { min: 0,    emoji: '🥚', name: "Tom's Egg" },
        { min: 100,  emoji: '🐣', name: 'Hatchling' },
        { min: 300,  emoji: '🐱', name: 'Kitty' },
        { min: 700,  emoji: '🐈', name: 'Jungle Cat' },
        { min: 1200, emoji: '🐅', name: 'Tiger' },
        { min: 2000, emoji: '🦄', name: 'Mythic Pal' },
    ];
    function petGet(key, dflt) { try { const v = localStorage.getItem(key); return v === null ? dflt : +v; } catch (e) { return dflt; } }
    function petStageFor(xp) {
        let idx = 0;
        PET_STAGES.forEach((st, i) => { if (xp >= st.min) idx = i; });
        return idx;
    }
    function petRender(celebrate) {
        const xp = petGet('typing.pet.xp', 0);
        const idx = petStageFor(xp);
        const st = PET_STAGES[idx];
        const next = PET_STAGES[idx + 1];
        const avatar = document.getElementById('pet-avatar');
        const nameEl = document.getElementById('pet-name');
        const equipped = (typeof petsEquipped === 'function') ? petsEquipped() : '';
        const equippedPet = equipped && typeof PETS !== 'undefined' ? PETS.find(p => p.name === equipped) : null;
        if (avatar) avatar.textContent = equippedPet ? equippedPet.emoji : st.emoji;
        if (nameEl) nameEl.textContent = (equippedPet ? equippedPet.name : st.name) + (next ? ` · ${xp}/${next.min} XP` : ' · MAX');
        const fill = document.getElementById('pet-fill');
        if (fill) fill.style.width = next ? Math.min(100, ((xp - st.min) / (next.min - st.min)) * 100) + '%' : '100%';
        if (celebrate) {
            const w = document.getElementById('pet-widget');
            if (w) { w.classList.remove('pet-celebrate'); void w.offsetWidth; w.classList.add('pet-celebrate'); }
            playBadgeSound();
        }
        return idx;
    }
    function petAddXp(n) {
        const before = petStageFor(petGet('typing.pet.xp', 0));
        const xp = petGet('typing.pet.xp', 0) + n;
        try { localStorage.setItem('typing.pet.xp', String(xp)); } catch (e) {}
        const after = petRender(before !== petStageFor(xp));
        if (after > before && PET_STAGES[after]) {
            gemmaSpeak(`My ${PET_STAGES[after].name} evolved!`, { duration: 4000 });
        }
    }

    // ---- Coins & eggs: earned by typing, spent on mystery pet eggs ----
    function coinsGet() { try { return parseInt(localStorage.getItem('typing.coins') || '0', 10) || 0; } catch (e) { return 0; } }
    function coinsSet(n) { try { localStorage.setItem('typing.coins', String(Math.max(0, Math.round(n)))); } catch (e) {} }
    function coinsAdd(n) {
        // Coins may ONLY be earned by typing practice — this is the single gate
        // through which every earning path flows (keystrokes, lesson/test/pass bonuses).
        if (!isTypingEarn(n)) return;
        coinsSet(coinsGet() + n); coinsBadgeRender();
    }
    function isTypingEarn(n) {
        if (typeof n !== 'number' || !isFinite(n) || n <= 0) return false;
        if (typeof state === 'undefined') return false;
        // A typing practice session must be running (or just finished).
        return !!(state.isTestRunning || state.justFinished);
    }

    // --- Live earnings: coins accrue keystroke-by-keystroke while typing ---
    let liveSessionCoins = 0;
    let liveFloatTimer = null;
    function liveHudEl() { return document.getElementById('coin-hud'); }
    function liveHudSet() {
        const hud = liveHudEl();
        if (!hud) return;
        const cnt = document.getElementById('coin-hud-count');
        if (cnt) cnt.textContent = '+' + liveSessionCoins;
    }
    function liveHudShow(show) {
        const hud = liveHudEl();
        if (hud) hud.classList.toggle('hidden', !show);
    }
    function liveCoinPop() {
        const hud = liveHudEl();
        if (!hud) return;
        hud.classList.remove('pop');
        void hud.offsetWidth; // restart animation
        hud.classList.add('pop');
    }
    function liveCoinFly(x, y) {
        try {
            const el = document.createElement('div');
            el.className = 'coin-fly';
            el.textContent = '+1';
            el.style.left = (x + (Math.random() * 24 - 12)) + 'px';
            el.style.top = (y - 14) + 'px';
            document.body.appendChild(el);
            setTimeout(() => el.remove(), 850);
        } catch (e) {}
    }
    // Called for every CORRECT keystroke: pay 1 coin immediately.
    function liveEarnKeystroke(ev) {
        liveSessionCoins += 1;
        coinsAdd(1);
        liveHudSet();
        liveCoinPop();
        if (liveHudEl() && !liveHudEl().classList.contains('hidden')) {
            liveCoinFly(ev && ev.clientX ? ev.clientX : window.innerWidth - 80,
                        ev && ev.clientY ? ev.clientY : 40);
        }
    }
    function liveSessionReset() { liveSessionCoins = 0; liveHudSet(); }
    function coinsBadgeRender() {
        const el = document.getElementById('home-coin-badge');
        if (el) el.innerHTML = `<i class="fas fa-coins"></i> ${coinsGet()}`;
    }
    const EGGS = [
        { id: 'common', name: 'Common Egg', emoji: '\u{1F95A}', cost: 30, tiers: ['common', 'common', 'rare'], blurb: 'Mostly common pets' },
        { id: 'rare', name: 'Rare Egg', emoji: '\u{1F95A}', cost: 80, tiers: ['rare', 'rare', 'legendary'], blurb: 'Great odds of rare' },
        { id: 'golden', name: 'Golden Egg', emoji: '\u{1F95A}', cost: 200, tiers: ['legendary', 'legendary', 'rare'], blurb: 'A guaranteed legend!' },
    ];
    function eggsHatch(eggId) {
        const egg = EGGS.find(e => e.id === eggId);
        if (!egg) return null;
        const coins = coinsGet();
        if (coins < egg.cost) { showToast(`Need ${egg.cost - coins} more coins for a ${egg.name}!`, 'error'); return null; }
        coinsSet(coins - egg.cost);
        const unlocked = petsUnlocked();
        // Pick a rarity, then a pet of that rarity not already owned; if all owned, duplicate -> coin refund.
        const rar = egg.tiers[Math.floor(Math.random() * egg.tiers.length)];
        const pool = PETS.filter(p => p.rar === rar && unlocked.indexOf(p.name) === -1);
        let result = null;
        if (pool.length) {
            const pet = pool[Math.floor(Math.random() * pool.length)];
            unlocked.push(pet.name);
            petsSaveUnlocked(unlocked);
            if (!petsEquipped()) petsEquip(pet.name);
            result = { type: 'pet', pet };
        } else {
            // All pets of this rarity owned: refund + bonus
            const refund = rar === 'legendary' ? 100 : rar === 'rare' ? 40 : 15;
            coinsSet(coinsGet() + refund);
            result = { type: 'dupe', rar, refund };
        }
        coinsBadgeRender();
        return result;
    }

    function updateComboDisplay() {
        if (!comboDisplayEl) return;
        if (comboCount >= 3) {
            comboDisplayEl.classList.remove('hidden');
            comboCountEl.textContent = comboCount;
            comboDisplayEl.classList.remove('pulse');
            void comboDisplayEl.offsetWidth;
            comboDisplayEl.classList.add('pulse');
        } else {
            comboDisplayEl.classList.add('hidden');
        }
    }

    function comboMilestone() {
        const panel = document.getElementById('buddy-panel');
        if (panel) {
            panel.classList.add('celebrating');
            clearTimeout(panel._celT);
            panel._celT = setTimeout(() => panel.classList.remove('celebrating'), 1500);
        }
        buddySay(`🔥 Combo x${comboCount}! Roaring streak!`, 1800);
        confettiBurst(24);
        gemmaReact('combo', { n: comboCount });
    }

    function recordCelebration(wpm, prevBest) {
        showToast(`🎉 NEW RECORD! ${wpm} WPM (previous best ${prevBest})`, 'success');
        buddySay(`New personal best — ${wpm} words per minute!`, 4000);
        confettiBurst(130);
        playSuperStarSound();
        gemmaReact('record', { wpm });
    }

    // ---- Cheetah Race: Bo vs. a ghost running at target pace ----
    const raceTrack = document.getElementById('race-track');
    const runnerPlayer = document.getElementById('runner-player');
    const runnerGhost = document.getElementById('runner-ghost');
    let raceInterval = null;
    let raceActive = false;
    let raceTotal = 0;
    let raceTargetCps = 0;
    let raceStart = null;

    function startRace(lesson) {
        if (!raceTrack) return;
        raceTotal = lesson.text.length;
        // GHOST_PACE controls the cheetah's speed as a fraction of target pace.
        // 1.0 = VERY HARD: the cheetah runs at full target WPM — you must keep
        // pace perfectly just to stay with it.
        const GHOST_PACE = 1.0;
        raceTargetCps = (lesson.targetWpm * 5 * GHOST_PACE) / 60; // chars per second
        raceStart = null;
        raceActive = true;
        raceTrack.classList.remove('hidden');
        if (runnerPlayer) runnerPlayer.style.left = '2%';
        if (runnerGhost) { runnerGhost.style.left = '2%'; runnerGhost.classList.remove('ahead'); }
        clearInterval(raceInterval);
        raceInterval = setInterval(updateGhostRunner, 100);
    }

    function updatePlayerRunner() {
        if (!raceActive || !raceTotal || !runnerPlayer) return;
        if (raceStart === null) raceStart = Date.now();
        const pct = Math.min(100, (state.input.length / raceTotal) * 100);
        runnerPlayer.style.left = (2 + pct * 0.88) + '%';
        updateRaceMood();
    }

    function updateGhostRunner() {
        if (!raceActive || !raceTotal || !runnerGhost) return;
        if (raceStart === null) return; // hasn't started typing yet
        const elapsed = (Date.now() - raceStart) / 1000;
        const chars = raceTargetCps * elapsed;
        const pct = Math.min(100, (chars / raceTotal) * 100);
        runnerGhost.style.left = (2 + pct * 0.88) + '%';
        updateRaceMood();
    }

    function updateRaceMood() {
        if (!runnerPlayer || !runnerGhost) return;
        const playerPct = raceTotal ? (state.input.length / raceTotal) : 0;
        const ghostLeft = parseFloat(runnerGhost.style.left) || 2;
        const playerLeft = parseFloat(runnerPlayer.style.left) || 2;
        runnerPlayer.classList.toggle('ahead', playerLeft >= ghostLeft);
        runnerGhost.classList.toggle('ahead', ghostLeft > playerLeft);
    }

    function endRace() {
        raceActive = false;
        clearInterval(raceInterval);
    }

    function hideRace() {
        endRace();
        if (raceTrack) raceTrack.classList.add('hidden');
    }

    function updateStats() {
        if (!state.isTestRunning || !state.startTime) return;
        const timeElapsed = (new Date() - state.startTime) / 1000 / 60; if (timeElapsed === 0) return;
        wpmEl.textContent = Math.round((state.input.length / 5) / timeElapsed);
        let errors = state.input.split('').reduce((acc, char, index) => (index < state.text.length && char !== state.text[index]) ? acc + 1 : acc, 0);
        accuracyEl.textContent = state.input.length > 0 ? Math.round(((state.input.length - errors) / state.input.length) * 100) : 100;
        gemmaFollowProgress();
        if (pitState.active) {
            let c = 0;
            for (let i = 0; i < state.input.length; i++) { if (state.text[i] === '.' && state.input[i] === '.') c++; }
            if (c !== pitState.crossings) { pitState.crossings = c; pitRender(); }
        }
    }

    function showResults() {
        try { liveHudShow(false); } catch (e) {}
        const lesson = state.activeLesson || lessons[state.currentLessonIndex];
        if (!lesson) return;
        const finalWpm = parseInt(wpmEl.textContent);
        const finalAcc = parseInt(accuracyEl.textContent);
        // ---- Typing test flow: save history, show test-specific summary ----
        if (testState && lesson.isTest) {
            const kind = testState.kind;
            testHistorySave({
                kind: kind,
                duration: testState.duration || 0,
                pages: testState.pages || 0,
                row: testState.row || '',
                wpm: finalWpm,
                acc: finalAcc,
                at: new Date().toISOString(),
            });
            const target = { wpm: lesson.targetWpm || testTargetWpm(), acc: lesson.targetAcc || 92 };
            const beat = finalWpm >= target.wpm && finalAcc >= target.acc;
            if (resultsTitleEl) {
                resultsTitleEl.textContent = beat ? 'Test Passed! 🎉' : 'Test Complete! 📝';
                resultsTitleEl.classList.toggle('fail-title', !beat);
            }
            resultsSummaryEl.innerHTML = `Your Speed: <b>${finalWpm} WPM</b> | Your Accuracy: <b>${finalAcc}%</b> (Target: ${target.wpm} WPM @ ${target.acc}%)`;
            resultsMessageEl.className = beat ? 'pass' : '';
            const best = testBest(kind);
            resultsMessageEl.textContent = beat
                ? (finalWpm >= best ? '🏆 New personal best for this test type!' : 'Great run! Your best here is ' + best + ' WPM.')
                : (finalWpm >= best ? 'Solid test! Push a little harder to beat the target.' : 'Your best here is ' + best + ' WPM — keep practicing!');
            if (beat) { petAddXp(20); coinsAdd(15); buddyCelebrate(); playSuccessSound(); }
            else { petAddXp(5); }
            testState = null;
            nextLessonBtn.classList.add('hidden');
            const pill = document.getElementById('test-timer-pill');
            if (pill) pill.classList.add('hidden');
            resultsModal.classList.remove('hidden');
            recordSession(finalWpm, finalAcc, beat);
            return;
        }
        // Title reflects the ACTUAL outcome — no more "Mission Complete" on a fail.
        if (resultsTitleEl) {
            const eff0 = effectiveTargets(lesson);
            const won = finalWpm >= eff0.wpm && finalAcc >= eff0.acc;
            resultsTitleEl.textContent = won
                ? (lesson.isLearn ? "Step Complete! 🎉" : lesson.isChallenge ? "Challenge Complete! 🎉" : "Mission Complete! 🎉")
                : (lesson.isLearn ? "Not Quite — Try Again! 💪" : lesson.isChallenge ? "Not Quite — Try Again! 💪" : "Mission Failed 💪");
            resultsTitleEl.classList.toggle('fail-title', !won);
        }
        resultsSummaryEl.innerHTML = `Your Speed: <b>${finalWpm} WPM</b> | Your Accuracy: <b>${finalAcc}%</b>`;
        const eff = effectiveTargets(lesson);
        const passed = finalWpm >= eff.wpm && finalAcc >= eff.acc;
        // Star rating: 1 = passed, 2 = strong, 3 = outstanding
        let stars = 0;
        if (passed) {
            stars = 1;
            const strong = finalWpm >= eff.wpm * 1.10 && finalAcc >= Math.min(100, eff.acc + 1);
            const outstanding = finalWpm >= eff.wpm * 1.25 && finalAcc >= 98;
            if (strong) stars = 2;
            if (outstanding) stars = 3;
        }
        renderStars(stars);
        saveStars(stars);
        // Offer a harder challenge when the mission was failed (unless already in Hard).
        if (tryHardBtn) {
            const canSuggestHard = !passed && difficulty !== 'hard' && !lesson.isLearn && !lesson.isChallenge;
            tryHardBtn.classList.toggle('hidden', !canSuggestHard);
        }
        if (!lesson.pit) petAddXp(passed ? (stars >= 3 ? 60 : stars === 2 ? 40 : 25) : 5);
        if (passed) {
            let gain = lesson.isChallenge ? (stars >= 3 ? 40 : 25) : (stars >= 3 ? 30 : stars === 2 ? 20 : 12);
            if (typeof boostActive === 'function' && boostActive()) {
                gain *= 2;
                try { boostConsume(); } catch (e) {}
                showToast('⚡ 2x coin boost applied!', 'success');
            }
            coinsAdd(gain);
        }
        if (lesson.isChallenge && lesson.pit) {
            const won = pitState.lives > 0;
            if (won) { pitWin(); }
            else { resultsMessageEl.textContent = `You fell into the pit after ${pitState.crossings} crossings. The bridge was there — watch those letters!`; resultsMessageEl.className = 'fail'; }
            petAddXp(won ? 50 : 5);
            if (won) coinsAdd(35);
            try { petsCheckNew(); } catch (e) {}
            nextLessonBtn.classList.add('hidden');
        } else if (lesson.isChallenge) {
            nextLessonBtn.classList.add('hidden');
            if (passed) {
                challengesWon++;
                if (lesson.isDaily) {
                    if (dailyBtn) dailyBtn.classList.add('done');
                    const du = currentUserId();
                    if (du) api('/api/daily/complete', { method: 'POST', body: JSON.stringify({ user: du }) }).catch(() => {});
                    resultsMessageEl.textContent = "Daily challenge complete! The jungle is proud of you. 🌟";
                } else {
                    resultsMessageEl.textContent = lesson.note ? `Challenge conquered! ${lesson.note}` : "Challenge conquered!";
                }
                resultsMessageEl.className = 'pass';
                showToast(lesson.isDaily ? "🌟 Daily challenge complete!" : "Challenge complete — nice typing!", "success");
            } else {
                resultsMessageEl.textContent = `So close! Target was ${eff.wpm} WPM @ ${eff.acc}%. Take another shot.`;
                resultsMessageEl.className = 'fail';
            }
        } else if (lesson.isLearn) {
            if (passed) {
                markLearnDone(lesson.learnStep);
                const isLast = lesson.learnStep >= CURRICULUM.length - 1;
                resultsMessageEl.textContent = isLast
                    ? "You've learned every key group — amazing work! 🎓 You finished the course!"
                    : "Great job! Ready for the next keys?";
                resultsMessageEl.className = 'pass';
                // Offer to continue to the next step (was: hidden, leaving only Try Again)
                nextLessonBtn.textContent = isLast ? "Finish 🎓" : "Next Step ➡";
                nextLessonBtn.classList.remove('hidden');
            } else {
                resultsMessageEl.textContent = `Target was ${eff.wpm} WPM @ ${eff.acc}%. Let's try this step again!`;
                resultsMessageEl.className = 'fail';
                nextLessonBtn.classList.add('hidden');
            }
        } else {
            if (passed) { resultsMessageEl.textContent = "Excellent! You passed the target."; resultsMessageEl.className = 'pass'; nextLessonBtn.classList.remove('hidden'); }
            else { resultsMessageEl.textContent = "You can do better. Try again to pass."; resultsMessageEl.className = 'fail'; nextLessonBtn.classList.add('hidden'); }
            nextLessonBtn.textContent = (state.currentLessonIndex >= lessons.length - 1) ? "Finish Course" : "Next Mission";
        }
        if (passed) {
            buddyCelebrate();
            playSuccessSound();
            if (stars === 3) {
                confettiBurst(170);
                buddySay("⭐ SUPER STAR! Three stars! Roar-ific! ⭐", 5000);
                playSuperStarSound();
            }
        } else {
            buddyEncourage();
            playFailSound();
        }
        endRace();
        resultsModal.classList.remove('hidden');
        recordSession(finalWpm, finalAcc, passed);
    }

    // ============ Typing Tests (timed / page / 10-key) — typing.com style ============
    const TEST_WORDS = [
        'the','of','and','a','to','in','is','you','that','it','he','was','for','on','are',
        'as','with','his','they','I','at','be','this','have','from','or','one','had','by',
        'word','but','not','what','all','were','we','when','your','can','said','there','use',
        'an','each','which','she','do','how','their','if','will','up','other','about','out',
        'many','then','them','these','so','some','her','make','like','him','into','time','has',
        'look','two','more','write','go','see','number','way','could','people','my','than',
        'first','water','been','call','who','oil','now','find','long','down','day','did','get',
        'come','made','may','part','over','new','sound','take','only','little','work','know',
        'place','year','live','me','back','give','most','very','after','thing','just','name',
        'good','sentence','man','think','say','great','where','help','through','much','before',
        'line','right','too','mean','old','any','same','tell','boy','follow','came','want','show',
        'also','around','form','three','small','set','put','end','does','another','well','large',
        'big','even','such','turn','cause','run','four','keep','start','might','story','far','sea',
        'draw','left','late','walk','while','press','close','night','real','life','few','north',
        'tree','cross','since','hard','begin','eye','light','thought','went','without','however',
        'rhythm','strength','length','squirrel','sixth','twelfth','almost','certain','caught',
        'bought','thought','through','tough','enough','graph','phrase','rough','smooth','dough',
        'lieutenant','necessary','occurrence','perseverance','maintenance','independent','rhythm',
        'experience','difference','opportunity','immediately','particularly','significance',
        'recommend','committee','successful','accessible','vulnerable','conscientious',
        'bewildered','juxtapose','fluorescent','mysterious','chameleon','cryptography',
        'bureaucracy','pronunciation','surveillance','lieutenant','Wednesday','February',
        'kernel','syntax','variable','recursive','polymorphic','asynchronous',
        'quintessential','ephemeral','eloquent','surreptitious','obsequious',
        'pneumonoultramicrocosmic','antidisestablishmentarianism','floccinaucinihilipilification'
    ];
    const KEY_ROWS_TEST = {
        '1': 'qwertyuiop', '2': 'asdfghjkl', '3': 'zxcvbnm'
    };

    function testRandomWords(count) {
        const out = [];
        for (let i = 0; i < count; i++) out.push(TEST_WORDS[Math.floor(Math.random() * TEST_WORDS.length)]);
        return out.join(' ');
    }

    function testGenerateText(kind, size) {
        if (kind === 'tenkey') {
            const rows = KEY_ROWS_TEST[size] || KEY_ROWS_TEST['2'];
            const parts = [];
            const n = 22 + Math.floor(Math.random() * 10);
            for (let i = 0; i < n; i++) {
                // Random run of row letters, sometimes uppercase.
                let run = '';
                const len = 3 + Math.floor(Math.random() * 5);
                for (let j = 0; j < len; j++) {
                    const ch = rows[Math.floor(Math.random() * rows.length)];
                    run += (Math.random() < 0.2) ? ch.toUpperCase() : ch;
                }
                parts.push(run);
            }
            return parts.join(' ');
        }
        // Timed / page tests: mix plain hard words with numbers, punctuation
        // and casing traps so speed alone isn't enough.
        const words = [];
        const count = Math.max(120, Math.round(size));
        for (let i = 0; i < count; i++) {
            const r = Math.random();
            if (r < 0.12) {
                // A number token, sometimes long.
                const d = 2 + Math.floor(Math.random() * 6);
                let num = '';
                for (let j = 0; j < d; j++) num += Math.floor(Math.random() * 10);
                words.push(num);
            } else if (r < 0.2) {
                // Date-ish token: 2026/03/14 or 9:41
                words.push((Math.random() < 0.5 ? '20' : '19') + (20 + Math.floor(Math.random() * 10)) + '/' + (1 + Math.floor(Math.random() * 12)) + '/' + (1 + Math.floor(Math.random() * 28)));
            } else if (r < 0.28) {
                // Mixed-case trap word.
                const w = TEST_WORDS[Math.floor(Math.random() * TEST_WORDS.length)];
                let t = '';
                for (const c of w) t += (Math.random() < 0.4) ? c.toUpperCase() : c;
                words.push(t);
            } else if (r < 0.34) {
                // Punctuation-heavy word.
                const w = TEST_WORDS[Math.floor(Math.random() * TEST_WORDS.length)];
                words.push(w + ['?', '!', ';', ',', '...', '--'] [Math.floor(Math.random() * 6)]);
            } else if (r < 0.38) {
                // Two-word run joined by slash/ampersand.
                const a = TEST_WORDS[Math.floor(Math.random() * TEST_WORDS.length)];
                const b = TEST_WORDS[Math.floor(Math.random() * TEST_WORDS.length)];
                words.push(a + (Math.random() < 0.5 ? '/' : '&') + b);
            } else {
                words.push(TEST_WORDS[Math.floor(Math.random() * TEST_WORDS.length)]);
            }
        }
        return words.join(' ');
    }

    function testHistory() {
        try { return JSON.parse(localStorage.getItem('typing.tests.history') || '[]'); }
        catch (e) { return []; }
    }
    function testHistorySave(entry) {
        try {
            const h = testHistory();
            h.unshift(entry);
            localStorage.setItem('typing.tests.history', JSON.stringify(h.slice(0, 60)));
        } catch (e) {}
    }
    function testBest(kind) {
        return testHistory().reduce((m, e) => (e.kind === kind && e.wpm > (m || 0)) ? e.wpm : m, 0) || 0;
    }

    // ---- Active test state ----
    let testState = null; // { kind, duration, pages, page, wordCount, timer, remaining, finished }
    let lastTestParams = null; // params of the most recent test, for restart-after-result

    // ----- Shared stats helpers (used by tests & progress pages) -----
    const TREE_LEVELS = ['Sapling', 'Typing Tree', 'Blooming Tree', 'Fruitful Tree', 'Jungle Master'];
    function treeLevelFor(xp) {
        let lvl = 0;
        while (lvl < TREE_LEVELS.length - 1 && xp >= (lvl + 1) * 100) lvl++;
        return lvl;
    }
    function homeTotalXp() {
        try {
            const steps = JSON.parse(localStorage.getItem('typing.learn') || '[]').length;
            const p = JSON.parse(localStorage.getItem('typing.progress.' + (currentUserId() || 'guest')) || '{}');
            const missions = Object.entries(p.per_lesson || {}).filter(([k, e]) => k !== '-1' && k !== '-3' && k !== '-2' && e.passed).length;
            return steps * 60 + missions * 100 + (p.total_sessions || 0) * 10;
        } catch (e) { return 0; }
    }
    function homeStats() {
        try {
            const p = JSON.parse(localStorage.getItem('typing.progress.' + (currentUserId() || 'guest')) || '{}');
            return p;
        } catch (e) { return {}; }
    }
    function fmtMinutes(sec) {
        const m = Math.round((sec || 0) / 60);
        if (m < 60) return m + 'm';
        return Math.floor(m / 60) + 'h ' + (m % 60) + 'm';
    }

    function testTargetWpm() {
        const p = homeStats();
        const best = p.best_wpm || 0;
        // Way above your best — tests are meant to hurt.
        return Math.max(20, Math.round(best * 1.5 + 8));
    }

    function startTypingTest(kind, opts) {
        opts = opts || {};
        hideRace();
        testState = {
            kind: kind,
            duration: opts.duration || 0,          // seconds, 0 = unlimited
            pages: opts.pages || 1,
            page: 1,
            wordCount: opts.wordCount || 0,
            remaining: opts.duration || 0,
            timer: null,
            finished: false,
            row: opts.row || '',
            rowLabel: opts.rowLabel || '',
        };
        const title = opts.title || testTitle(kind, opts);
        lastTestParams = opts;
        const target = testTargetWpm();
        const accTarget = 97;
        state.activeLesson = {
            title: title,
            targetWpm: target,
            targetAcc: accTarget,
            isChallenge: false,
            isTest: true,
            testKind: kind,
        };
        state.currentLessonIndex = -2; // sentinel: test result, never recorded as mission progress
        lessonTitleEl.textContent = title;
        lessonTargetsEl.innerHTML = `Target: <b>${target} WPM</b> | <b>${accTarget}% ACC</b>` +
            (kind === 'timed' ? ` · <span id="test-inline-timer">${fmtTestTime(testState.remaining)}</span>` : '') +
            (kind === 'page' ? ` · Page <span id="test-page-num">1</span>/${opts.pages}` : '');
        inputFieldEl.classList.remove('hidden');
        inputFieldEl.value = '';
        inputFieldEl.focus();
        if (restartBtn) restartBtn.textContent = 'Restart Test';
        resultsModal.classList.add('hidden');
        // First text page.
        loadTestText(true);
        if (kind === 'timed') startTestTimer();
        showTestTimerPill();
        updateProgressPie(0);
        if ('speechSynthesis' in window) { try { window.speechSynthesis.cancel(); } catch (e) {} }
    }

    function testTitle(kind, opts) {
        if (kind === 'timed') return (opts.duration / 60) + ':00 Test';
        if (kind === 'page') return opts.pages + ' Page Test';
        return '10 Key Test — ' + (opts.rowLabel ? opts.rowLabel + ' row' : 'middle row');
    }

    function loadTestText(reset) {
        if (!testState) return;
        const ts = testState;
        let text;
        if (ts.kind === 'timed' || ts.kind === 'page') {
            text = testGenerateText('page', 220);
        } else {
            text = testGenerateText('tenkey', ts.wordCount);
        }
        state.text = text;
        state.input = '';
        state.startTime = null;
        state.isTestRunning = false;
        sessionStartMs = null;
        comboCount = 0; prevInputLen = 0;
        if (comboDisplayEl) comboDisplayEl.classList.add('hidden');
        lastWpmMilestone = 0; accWarned = false;
        wpmEl.textContent = '0';
        accuracyEl.textContent = '100';
        inputFieldEl.value = '';
        renderText();
        if (!reset && ts.kind === 'page') {
            const el = document.getElementById('test-page-num');
            if (el) el.textContent = String(ts.page);
        }
    }

    function fmtTestTime(sec) {
        sec = Math.max(0, sec);
        const m = Math.floor(sec / 60), s = sec % 60;
        return m + ':' + String(s).padStart(2, '0');
    }

    function showTestTimerPill() {
        let pill = document.getElementById('test-timer-pill');
        if (!pill) {
            pill = document.createElement('div');
            pill.id = 'test-timer-pill';
            document.body.appendChild(pill);
        }
        if (testState && testState.kind === 'timed') {
            pill.classList.remove('hidden');
            pill.innerHTML = '<i class="fas fa-stopwatch"></i> <span id="test-timer-val">' + fmtTestTime(testState.remaining) + '</span>';
        } else {
            pill.classList.add('hidden');
        }
    }

    function startTestTimer() {
        stopTestTimer();
        if (!testState || testState.kind !== 'timed') return;
        testState.timer = setInterval(() => {
            if (!testState) return;
            testState.remaining--;
            const el = document.getElementById('test-timer-val');
            if (el) el.textContent = fmtTestTime(testState.remaining);
            const inline = document.getElementById('test-inline-timer');
            if (inline) inline.textContent = fmtTestTime(testState.remaining);
            if (testState.remaining <= 0) {
                stopTestTimer();
                finishTest();
            } else if (testState.remaining === 10) {
                playFailSound(); // gentle urgency beep at 10s
            }
        }, 1000);
    }

    function stopTestTimer() {
        if (testState && testState.timer) { clearInterval(testState.timer); testState.timer = null; }
    }

    function finishTest() {
        if (!testState || testState.finished) return;
        testState.finished = true;
        stopTestTimer();
        state.isTestRunning = false;
        // Compute final stats from the text typed so far.
        const typed = state.input;
        const elapsedMin = (testState.kind === 'timed' && testState.duration)
            ? testState.duration / 60
            : (sessionStartMs ? Math.max(0.05, (Date.now() - sessionStartMs) / 60000) : 0.05);
        const correct = typed.split('').filter((c, i) => c === state.text[i]).length;
        const wpm = Math.round((correct / 5) / elapsedMin);
        const errors = typed.split('').filter((c, i) => c !== state.text[i]).length;
        const acc = typed.length > 0 ? Math.round(((typed.length - errors) / typed.length) * 100) : 0;
        wpmEl.textContent = wpm;
        accuracyEl.textContent = acc;
        inputFieldEl.blur();
        showResults();
    }

    // ---- Tests page rendering ----
    function renderTestsPage() {
        const box = document.getElementById('home-tests-page');
        if (!box) return;
        const hist = testHistory();
        const recent = hist.slice(0, 5);
        const bestTimed = testBest('timed'), bestPage = testBest('page'), bestKey = testBest('tenkey');
        const fmtTs = iso => { try { return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' ' + new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } };

        const timedCard = (dur, label) => `
            <div class="tt-row">
                <span class="tt-label">${label}</span>
                <button class="tt-start" data-test="timed" data-dur="${dur}"><i class="fas fa-play"></i> Start Test</button>
            </div>`;
        const pageCard = (pages) => `
            <div class="tt-row">
                <span class="tt-label">${pages} Page Test</span>
                <button class="tt-start" data-test="page" data-pages="${pages}"><i class="fas fa-play"></i> Start Test</button>
            </div>`;
        const keyCard = (row, label) => `
            <div class="tt-row">
                <span class="tt-label">${label}</span>
                <button class="tt-start" data-test="tenkey" data-row="${row}"><i class="fas fa-play"></i> Start Test</button>
            </div>`;

        box.innerHTML = `
        <div class="tt-wrap">
            <div class="tt-list">
                <div class="tt-section">Timed Tests</div>
                <div class="tt-card">
                    ${timedCard(120, '2:00 Test')}
                    ${timedCard(180, '3:00 Test')}
                    ${timedCard(300, '5:00 Test')}
                </div>
                <div class="tt-section">Page Tests</div>
                <div class="tt-card">
                    ${pageCard(1)}
                    ${pageCard(2)}
                    ${pageCard(3)}
                </div>
                <div class="tt-section">10 Key Tests</div>
                <div class="tt-card">
                    ${keyCard('2', 'Home Row (ASDF JKL;)')}
                    ${keyCard('1', 'Top Row (QWERTYUIOP)')}
                    ${keyCard('3', 'Bottom Row (ZXCVBNM)')}
                </div>
                <div class="tt-section">Recent Test Results</div>
                <div class="tt-card tt-recent">
                    ${recent.length ? recent.map(e => `
                        <div class="tt-recent-row">
                            <span class="tt-recent-kind">${e.kind === 'timed' ? '⏱' + (e.duration / 60) + ':00' : e.kind === 'page' ? '📄 ' + e.pages + 'pg' : '🎹 ' + (e.rowLabel || '')}</span>
                            <span class="tt-recent-val">${e.wpm} WPM · ${e.acc}%</span>
                            <span class="tt-recent-date">${fmtTs(e.at)}</span>
                        </div>`).join('') : '<div class="tt-recent-empty">No tests yet — take your first test above!</div>'}
                </div>
            </div>
            <div class="tt-side">
                <div class="tt-side-card">
                    <div class="tt-side-title">Your Test Stats</div>
                    <div class="tt-stat-row"><span>⏱ Best timed test</span><b>${bestTimed || '—'} WPM</b></div>
                    <div class="tt-stat-row"><span>📄 Best page test</span><b>${bestPage || '—'} WPM</b></div>
                    <div class="tt-stat-row"><span>🎹 Best 10-key test</span><b>${bestKey || '—'} WPM</b></div>
                </div>
                <div class="tt-side-card tt-tip">
                    <div class="tt-side-title">💡 Test Tip</div>
                    <p>Tests measure raw speed on brand-new text — no memorizing! Aim for steady rhythm; panic typing costs accuracy points. Your target is set just above your best lesson speed.</p>
                </div>
                <canvas id="tt-chart" width="320" height="160"></canvas>
            </div>
        </div>`;

        // Wire the start buttons.
        box.querySelectorAll('.tt-start').forEach(btn => {
            btn.addEventListener('click', () => {
                const kind = btn.dataset.test;
                if (kind === 'timed') {
                    const dur = parseInt(btn.dataset.dur, 10);
                    startTypingTest('timed', { duration: dur });
                } else if (kind === 'page') {
                    const pages = parseInt(btn.dataset.pages, 10);
                    startTypingTest('page', { pages: pages });
                } else {
                    const row = btn.dataset.row;
                    startTypingTest('tenkey', {
                        wordCount: row === '1' ? 60 : 55,
                        row: row === '1' ? 'top row' : row === '2' ? 'home row' : 'bottom row',
                        rowLabel: row === '1' ? 'top' : row === '2' ? 'home' : 'bottom',
                    });
                }
            });
        });

        // Mini sparkline of recent WPM.
        drawTestChart(hist);
    }

    function drawTestChart(hist) {
        const c = document.getElementById('tt-chart');
        if (!c || !c.getContext) return;
        const ctx = c.getContext('2d');
        const W = c.width, H = c.height;
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#dfe6ec';
        ctx.strokeRect(0.5, 0.5, W - 1, H - 1);
        const pts = hist.slice(0, 8).reverse();
        if (pts.length < 2) {
            ctx.fillStyle = '#8a97a3';
            ctx.font = '13px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('Take a few tests to see your WPM trend', W / 2, H / 2);
            return;
        }
        const max = Math.max(...pts.map(p => p.wpm), 10) * 1.15;
        ctx.strokeStyle = '#29a3dd';
        ctx.lineWidth = 2;
        ctx.beginPath();
        pts.forEach((p, i) => {
            const x = 14 + i * ((W - 28) / (pts.length - 1));
            const y = H - 16 - ((p.wpm / max) * (H - 32));
            i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.fillStyle = '#29a3dd';
        pts.forEach((p, i) => {
            const x = 14 + i * ((W - 28) / (pts.length - 1));
            const y = H - 16 - ((p.wpm / max) * (H - 32));
            ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
        });
        ctx.fillStyle = '#5b6b7a';
        ctx.font = '11px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('WPM trend (last ' + pts.length + ' tests)', 14, 16);
    }

    // ============ v2: progress persistence (SQLite backend, localStorage fallback) ============
    // ---- Auth: logged-in account (username + session token) ----
    function getAuth() {
        try { return JSON.parse(localStorage.getItem('typing.auth')) || null; } catch (e) { return null; }
    }
    function setAuth(user, token) {
        try { localStorage.setItem('typing.auth', JSON.stringify({ user, token })); } catch (e) {}
    }
    function clearAuth() {
        try { localStorage.removeItem('typing.auth'); } catch (e) {}
    }
    function currentUserId() {
        const a = getAuth();
        return (a && a.user) ? a.user : '';
    }
    function authToken() {
        const a = getAuth();
        return (a && a.token) ? a.token : '';
    }

    function localProgressKey() { return 'typing.progress.' + (currentUserId() || 'guest'); }

    function localProgress() {
        try { return JSON.parse(localStorage.getItem(localProgressKey())) || { per_lesson: {}, total_sessions: 0, total_practice_seconds: 0, best_wpm: 0, streak_days: 0 }; }
        catch (e) { return { per_lesson: {}, total_sessions: 0, total_practice_seconds: 0, best_wpm: 0, streak_days: 0 }; }
    }

    function saveLocalProgress(p) {
        try { localStorage.setItem(localProgressKey(), JSON.stringify(p)); } catch (e) { /* storage full/blocked */ }
    }

    async function api(path, options = {}) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), options.timeout || 15000);
        const headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
        const tok = authToken();
        if (tok) headers['X-Token'] = tok;
        try {
            const resp = await fetch(API_BASE + path, {
                method: options.method || 'GET',
                headers,
                body: options.body,
                signal: controller.signal,
            });
            if (resp.status === 401) {
                let detail = '';
                try { detail = (await resp.json()).detail || ''; } catch (e) { /* ignore */ }
                if (tok && !/\/api\/(login|register)$/.test(path)) handleAuthExpired();
                throw new Error(detail || 'Please log in to use this feature.');
            }
            if (!resp.ok) {
                let detail = '';
                try { detail = (await resp.json()).detail || ''; } catch (e) { /* ignore */ }
                throw new Error(detail || `HTTP ${resp.status}`);
            }
            return await resp.json();
        } finally { clearTimeout(timer); }
    }

    function computeErrors() {
        const text = state.text, input = state.input;
        const n = Math.min(text.length, input.length);
        const charCounts = {};
        const wordCounts = {};
        const spans = [];
        let start = -1;
        for (let i = 0; i < text.length; i++) {
            if (!/\s/.test(text[i])) { if (start < 0) start = i; }
            else { if (start >= 0) { spans.push([start, i]); start = -1; } }
        }
        if (start >= 0) spans.push([start, text.length]);
        const seen = new Set();
        for (let i = 0; i < n; i++) {
            if (input[i] !== text[i]) {
                const c = text[i];
                if (c && !/\s/.test(c)) charCounts[c] = (charCounts[c] || 0) + 1;
                for (let s = 0; s < spans.length; s++) {
                    if (i >= spans[s][0] && i < spans[s][1]) {
                        const w = text.slice(spans[s][0], spans[s][1]).toLowerCase();
                        if (w.length > 1 && !seen.has(w)) { seen.add(w); wordCounts[w] = (wordCounts[w] || 0) + 1; }
                        break;
                    }
                }
            }
        }
        return { chars: charCounts, words: wordCounts };
    }

    async function recordSession(wpm, accuracy, passed) {
        const lesson = state.activeLesson || lessons[state.currentLessonIndex];
        const isChallenge = !!(lesson && lesson.isChallenge);
        const isLearn = !!(lesson && lesson.isLearn);
        const lessonIndex = isChallenge ? -1 : (isLearn ? -3 : state.currentLessonIndex);
        const durationS = sessionStartMs ? (Date.now() - sessionStartMs) / 1000 : 0;
        const user = currentUserId();
        const { chars, words } = computeErrors();

        // Optimistic local mirror (works offline / static hosting).
        const p = localProgress();
        const key = String(lessonIndex);
        const entry = p.per_lesson[key] || { best_wpm: 0, best_accuracy: 0, attempts: 0, passed: 0 };
        const prevBest = entry.best_wpm || 0;
        entry.attempts += 1;
        if (wpm > entry.best_wpm) { entry.best_wpm = wpm; entry.best_accuracy = accuracy; }
        if (passed) entry.passed = 1;
        p.per_lesson[key] = entry;
        p.total_sessions += 1;
        p.total_practice_seconds += durationS;
        p.best_wpm = Math.max(p.best_wpm || 0, wpm);
        p.today = new Date().toISOString().slice(0, 10);
        // Keep a recent-history mirror (used for guests/offline; server is source of truth when logged in).
        if (!Array.isArray(p.recent)) p.recent = [];
        p.recent.unshift({
            lesson_index: lessonIndex,
            lesson_title: lesson ? lesson.title : '',
            wpm, accuracy, passed: passed ? 1 : 0,
            created_at: new Date().toISOString().slice(0, 16).replace('T', ' '),
        });
        p.recent = p.recent.slice(0, 20);
        saveLocalProgress(p);
        renderProgress(p);
        // Personal-best celebration (regular lessons only, not first attempt)
        if (!isChallenge && prevBest > 0 && wpm > prevBest) recordCelebration(wpm, prevBest);
        checkBadges(p);

        if (!user) return; // guest: local only
        try {
            const data = await api('/api/sessions', {
                method: 'POST',
                body: JSON.stringify({
                    user,
                    lesson_index: lessonIndex,
                    lesson_title: lesson ? lesson.title : '',
                    wpm, accuracy, passed,
                    duration_s: Math.round(durationS * 10) / 10,
                    error_chars: chars,
                    error_words: Object.keys(words),
                }),
            });
            renderProgress(data.progress);
            checkBadges(data.progress);
            apiAvailable = true;
        } catch (e) {
            apiAvailable = false;
            console.warn('Progress API unavailable, using local storage:', e.message);
        }
    }

    function formatDuration(seconds) {
        const m = Math.round(seconds / 60);
        if (m < 60) return `${m}m`;
        const h = Math.floor(m / 60);
        return `${h}h ${m % 60}m`;
    }

    const LEVELS = [[70, 'Master', 'fa-crown'], [55, 'Expert', 'fa-gem'], [40, 'Typist', 'fa-bolt'], [25, 'Apprentice', 'fa-feather'], [0, 'Novice', 'fa-seedling']];
    function levelFor(wpm) {
        let cur = LEVELS[LEVELS.length - 1];
        for (const l of LEVELS) { if (wpm >= l[0]) { cur = l; break; } }
        const next = LEVELS.map(l => l[0]).filter(t => t > wpm).sort((a, b) => a - b)[0] || null;
        return { name: cur[1], icon: cur[2], next };
    }

    // ---- Difficulty picker: scales mission targets ----
    const DIFFICULTY = {
        easy:    { wpm: 0.6,  acc: -6 },
        normal:  { wpm: 1.0,  acc: 0 },
        hard:    { wpm: 2.0,  acc: 5 },
        extreme: { wpm: 4.0,  acc: 15 },
    };

    // Easy mode swaps in short, gentle passages. Each mission has a POOL of
    // passages; one is picked at random per attempt and the same one never
    // repeats twice in a row, so lessons always feel fresh.
    const EASY_TEXT = {
        1: [
            "ASDF JKL; ASDF JKL;",
            "asdf jkl; asdf",
            "aaa sss ddd lll; kkk jjj fff",
            "fall; ask; sad; lad; flask;",
            "dad; add; fall; sad lads;",
        ],
        2: [
            "The cat is big. The dog is small.",
            "I see a fox. The fox runs.",
            "A log is on a hill.",
            "The cat can jump! The dog can run.",
            "It is a big day. The sun is hot.",
        ],
        3: [
            "I like to type fast.",
            "The map is on the rug.",
            "We can play outside.",
            "My bag is red and small.",
            "The fish can swim fast.",
        ],
        4: [
            "fall; half; sad;",
            "a pad; a bad; glass;",
            "sad lads; gas; flask;",
            "half gas; a sad path;",
        ],
        5: [
            "The quiet typist wrote words.",
            "We type on the desk now.",
            "Press the key with care.",
            "Rows of keys shine bright.",
        ],
        6: [
            "Call 555-0198.",
            "It is 9:30 AM today.",
            "The cost is $18.75.",
            "Order #42 ships on Jan 3.",
        ],
        7: [
            "Where are you going?",
            "Is the sky blue today?",
            '"I am fine," she said.',
            "Can we go home now?",
        ],
        8: [
            "Type with care and calm.",
            "Keep your eyes on the text.",
            "Slow is smooth. Smooth is fast.",
            "Breathe, then type with joy.",
        ],
    };
    // Hard mode: tougher passages per mission, picked at random, no repeats.
    const HARD_TEXT = {
        1: [
            "asdf jkl; ask a lad; a fad; adds salsa; a flaw; flask; jazz; dazed; fads;",
            "aaa zzz xxx; quick jabs; lazy dogs; vexed fads; waltz; jazz band;",
            "the fax; jinxed; gaze; blaze; waxed; the vixen deftly caught the quartz fox;",
        ],
        2: [
            "The quick brown fox jumps over the lazy dog while the jaguar prowls nearby.",
            "Six slippery sphinxes quizzed every wandering vixen about the zany wizard.",
            "Blazing jivers vexed calm kings, while exotic wizards quaffed fizzy nectar.",
        ],
        3: [
            "The synchronized choreography of elephants and jesters baffled the sophisticated audience.",
            "Extraordinary juxtapositions of velvety twilight and crystalline rivers demanded photographic precision.",
            "The xylophone's jazzy overture mesmerized the skeptical audience of sophisticated critics.",
        ],
        4: [
            "Rhythm and jazz saxophones quivered; the brazen vixen jumped over the lazy wizard's gaze.",
            "The fjord's quartz cliffs puzzled vexedographers, while jazzy sphinxes quaffed fizzy nectar.",
            "Ambidextrous jesters juggled exotic quartz above the fjord's brazen, dizzying cascade.",
        ],
        5: [
            "The typographer's juxtaposition of zephyrs and fjords demanded extraordinary precision.",
            "Waltzing sphinxes quoted Byzantine maxims while jazz quartets improvised above the fog.",
            "The extraordinary undergraduate's aphorisms about quadratic fjords baffled every skeptical critic.",
        ],
        6: [
            "Dial 555-0198 by 9:30 AM on Dec 31, 2025; invoice #4271 costs $1,337.50 (not $1,373.50!).",
            "Meet at 7:45 PM near gate 13B; flight QZ-4271 departs 2025-12-31 at 11:59 PM sharp.",
            "Order #8842: 3.5 kg of $12.75 saffron, plus 42% tax, due by 5:30 PM on Feb 29, 2024.",
        ],
        7: [
            "Wherefore art thou, yonder jester? asked the wizened judge, stroking his long silver beard.",
            "Behold the quartz bracelet! she whispered, adjusting her diamond brooch with a sly grin.",
            'The wizard asked, "Wherefore art thou?"; the jester replied, "Why, everywhere — obviously!"',
        ],
        8: [
            "The jazz band's extraordinary performance bewildered critics: pixies danced, jesters juggled quartz, and every fox waltzed gracefully through the bewildering finale.",
            "Quick zebras jumped over 42 lazy dogs while wizards quaffed fizzy nectar — an extraordinary, jazzy, dazzling spectacle that left every skeptical critic baffled and delighted.",
            "Extraordinary vixens jived beneath the waltzing moonlight, their jazzy movements dazzling spectators who forgot to breathe during the bewildering, magnificent finale.",
        ],
    };

    // Learn-mode pools: gentler / tougher practice text per curriculum step.
    // Each step maps to an array of passages; one is picked at random, never
    // the same one twice in a row.
    const LEARN_EASY = [
        ["aaa sss; ddd fff;", "sad; dad;", "a sad dad;", "dad; fad; gas; sad", "asdf jkl; asdf jkl;", "fff ddd sss aaa; all sad dads;", "add; fad; gas; sass;"],
        ["jjj kkk; lll;", "ask; lad;", "a lad; a lash;", "ask a lad; jkl", "jkl; asdf; jkl; asdf;", "kalk; jall; flak; skull; jack;"],
        ["a sad lad;", "add; fall;", "sad lads;", "a lad adds;", "fall; flask; flak; jack; salad;"],
        ["wet; rest; tree;", "are; eat; west;", "the tree is wet;", "rest; west; tree; are", "ate; rate; tare; set; net; yet;"],
        ["you; toy; pot;", "quote; quiet;", "you are quiet;", "pot; toy; you; quote", "top; stop; shop; spot; not; got;"],
        ["box; vex; text;", "verb; civet;", "a vexed box;", "text; vex; box; verb"],
        ["man; name; mince;", "and; moment;", "a man and his name;", "mince; man; name; and"],
        ["123 456;", "call 555;", "#42 and $18.75;", "9:30 AM; 2026; 1-2-3"],
        ["the quick brown fox;", "the lazy dog jumps;", "pack my box;", "how vexingly quick!"],
    ];

    // Extreme mode's own passages: symbols, digits, case flips, and tongue
    // twisters all at once — built to break casual typists.
    const BRUTAL_TEXT = {
        1: [
            `q!w@e#r$ t%y^u&i*o(p) z-X_c+v ;l:[{a}]s}\"d'<f,>?g~`+"`"+`h |\\/;`,
            `12:34 ~9!8 @7#6 $5%4 ^3&2 *1(p0 ;lkjh [{gf}ds \"aq\" '<ze' >xc? vb~nm ,mko`,
            `A1b2C3d4E5f6G7h8! @#$%^&*()QWERTYuiop[] ZXCVBNM,./;'\\|`+"`"+`~ 9+8=7-6*5/4^3%2#`,
        ],
        2: [
            `The 47 q*(u)ant|zoph0nes' J!ne--BonDS mAxIMs (2,718) \"nEvEr tUsSeL\" @ 11:59:59 PM?`,
            `WhAt A BoTtLe! He LAUGHED, \"n0 wAy,\" she rEpLiEd; thE 5% dIsCoUnT exPiReS 03/31/2026!!`,
            `JumP! 3x \"quIcK br0wn f0x\" + 7x \"sLoW gReY tUrTlE\" = ?? (r3f: #A-42, p.1337)`,
        ],
        3: [
            `ThE DiS-c0n-nEc-Ted PhILoSoPhErS' \" r3-FoRmS\" (12) wEaVeD uN-eX-pEc-tEd LyR-IsMs @ 92.7%`,
            `quInCeS's rAn-D0mLy ChOp-StIcKeD \"ex-quI-siTe\" jUkE-b0xEs; thE 0.9% rEfUnD rUleS!!`,
            `My-StErY FrIeNdS' \" D1s-Ney-ey\" r3-cOrRs dIdN't sYmPaTh!Ze tH3 \"un-BE-l1eVaBlE\" eNdInG?`,
        ],
        4: [
            `CmD>c:\\\\Users\\\\dave\\\\typing --v2.3|\"0.99\"<<3.14&&exit(1)//#pragma 10101010|0b1111`,
            `e=m*c^2; f(x)=SUM(n=0..INF) x^n/n! ; integral(0,1) e^(-x^2)dx=sqrt(pi)/2 ; log2(1024)=10 ; 7!=5040 ; pi=3.14159`,
            `git commit -m \"fix(bug#404)\" && npm run test -- --watch|tee log.txt; sudo !!  # 0xDEADBEEF`,
        ],
        5: [
            `The 137-jazzy-vexed-fox's f-l-e-tre waltz (\"SI, SENOR!\") juxTaPoSeS gamma=0.5772 & delta3_21=9378.`,
            `Wh1l3 (cafe != cafe) { naive++; resume-- }; // the 5% chou-zhe wo bu zh-dao \"un\" da! 0x2F`,
            `Q3& \"ole!\" para8.5 \"uber-faux\" 60/40 split ~0.618 - the o-decimal 3.14159... phi=(1+sqrt(5))/2 ~1.6180`,
        ],
        6: [
            `INVOICE #0042-BC: 17.5kg @ $94.13/kg, 8.75% VAT, due 2026-03-31T23:59:59Z, ref AC-77391-E.`,
            `Flight BA2491, seat 14A, gate T5-B, boards 06:45 local (UTC-05:00); call +44 20 7946 0123.`,
            `Rx: 42 tabs q6h x3d, then prn; refill #2 of 5; DOB 11/07/1984; MRN 00-7734-2A; tel 555-0198.`,
        ],
        7: [
            `She whispered, \"It's not 'its'—it's 'it's'!\" \"No, ITS!\" he growled. \"Both of yOu are...\"`,
            `\"Wait—whose? Who's? You're YOU'RE...\" she gasped. \"Effect? Affect? BOTH, apparently!!\"—7(3)`,
            `The quote's \"nested\" apostrophes' —em dashes— ...ellipses... (parentheses); [brackets] {braces}`,
        ],
        8: [
            `The 0.9%-obscure, ex-qui-si-te (1847) \"phleg-matic\" juxTaPoSiTiOn—\"un-be-lie-va-ble\"—bewil-dcred 137 critics; \"SI!\" they cried. (Ref: #X-42, p.3, l.19)`,
            `CmD> run --hard \"quIcK|sLoW\" && verify(0xDEADBEEF==3735928559) || echo \"Ooo!\" ; sleep(3.14159); exit 0 # 01010101|pi=3.14|sqrt(2)=1.41421356`,
            `Wh1l3 (trUe) { Cafe=\"naive\"; resume++; Uber=\"faux\"; } // 0% certainty: the 7 waltz-ing jive-B0x (v2.3) crAsHeS @ line 4,291!`,
        ],
    };

    const LEARN_HARD = [
        ["adjacent jinxed; gazed blazed; the vixen deftly taxed quartz;",
         "flags and jazz; waxed lax dazed fjords;", "sadness; gaffs; jazz band; dazzling fax;"],
        ["half-jackets; jackals; shacked; khaki; blackjacks; flask and jazz;",
         "hallmarks; lashings; jazz halcyon days;", "jackals hacked khaki flasks; jaded lax jazz;"],
        ["a jaded lad flasks gas; the shabby jackal gagged;",
         "half-sad lads dash and flask;", "glad badges flash; a sad jaguar asks for flask after flask;"],
        ["the wary typist rewetted every treasured text;",
         "waterlogged westerlies trekked west;", "quiet were the ancient trees; rest amidst the wetter weather;"],
        ["you quote your poet's poetry; ouija and opaque typology;",
         "toys atop the quiet potter's pottery output;", "your opus on typographic quietude; ouija poetry;"],
        ["the vexed vibex box; exact civics vexed the bravo vox;",
         "jazz buzzed; textboxed; the vixen exacted context;", "complex vexation boxed each civic verb;"],
        ["momentous commands connect; mincemeal and commemorate;",
         "many manganese minesmen mentioned mundane monomers;", "commanding connections mention mincing mannerisms;"],
        ["Dial 555-0198 by 9:30 AM; invoice #4271 costs $1,337.50 (not $1,373.50!);",
         "1+2=3; 42% of $18.75; 2026-12-31 at 11:59 PM; gate 13B; flight QZ-4271;",
         "3.5 kg of $12.75 saffron; 42% tax; due 5:30 PM Feb 29, 2024; #8842;"],
        ["The quick brown fox jumps over 42 lazy dogs while wizards quaffed fizzy nectar.",
         "Extraordinary vixens jived beneath waltzing moonlight; pixies, jesters and quartz foxes bewilder every critic.",
         "Pack my box with five dozen liquor jugs; how vexingly quick daft zebras jump!"],
    ];

    // Tracks the last passage index shown per mission so the random pick never
    // immediately repeats the same lesson.
    const lastPassageIdx = {};
    function pickPassage(pool, key) {
        if (!pool || !pool.length) return null;
        if (pool.length === 1) return pool[0];
        let i;
        do { i = Math.floor(Math.random() * pool.length); } while (i === lastPassageIdx[key]);
        lastPassageIdx[key] = i;
        return pool[i];
    }

    // Very light fallback: trim a passage to its first short sentence/phrase.
    function simplifyText(text) {
        const t = (text || "").trim();
        // Split on sentence enders, keep the first chunk if it's short.
        const parts = t.split(/(?<=[.!?])\s+/);
        if (parts[0] && parts[0].length <= 40) return parts[0];
        // Otherwise take the first few words up to a space.
        const words = t.split(/\s+/);
        return words.slice(0, 6).join(" ");
    }

    function lessonTextFor(lesson, index) {
        // Learn-mode steps have their own difficulty pools.
        if (lesson && lesson.isLearn) {
            const step = lesson.learnStep || 0;
            if (difficulty === "easy") {
                const pool = LEARN_EASY[step];
                return pool ? pickPassage(pool, 'learneasy' + step) : lesson.text;
            }
            if (difficulty === "hard") {
                const pool = LEARN_HARD[step];
                return pool ? pickPassage(pool, 'learnhard' + step) : lesson.text;
            }
            if (difficulty === "extreme") {
                const pool = BRUTAL_TEXT[step + 1] || BRUTAL_TEXT[8];
                return pool ? pickPassage(pool, 'learnbrutal' + step) : lesson.text;
            }
            return lesson.text;
        }
        const missionNo = (typeof index === "number" && index >= 0 && index < 8) ? index + 1 : 0;
        if (difficulty === "easy") {
            // Only simplify the 8 core missions; challenges, daily, learn steps
            // and custom missions keep their own text.
            if (!missionNo) return lesson.text;
            const pool = EASY_TEXT[missionNo];
            return pool ? pickPassage(pool, 'easy' + missionNo) : simplifyText(lesson.text);
        }
        if (difficulty === "hard" || difficulty === "extreme") {
            if (!missionNo) return lesson.text;
            const pool = difficulty === "extreme" ? (BRUTAL_TEXT[missionNo] || BRUTAL_TEXT[8]) : HARD_TEXT[missionNo];
            return pool ? pickPassage(pool, difficulty + missionNo) : lesson.text;
        }
        return lesson.text;
    }
    let difficulty = 'hard';
    try { difficulty = localStorage.getItem('typing.difficulty') || 'normal'; } catch (e) {}
    if (!DIFFICULTY[difficulty]) difficulty = 'normal';
    function effectiveTargets(lesson) {
        const d = DIFFICULTY[difficulty] || DIFFICULTY.normal;
        return {
            wpm: Math.max(5, Math.round((lesson.targetWpm || 0) * d.wpm)),
            acc: Math.max(80, Math.min(99, Math.round((lesson.targetAcc || 90) + d.acc))),
        };
    }
    function updateDifficultyUI() {
        document.querySelectorAll('.diff-opt').forEach(b => b.classList.toggle('active', b.dataset.diff === difficulty));
    }
    function setDifficulty(diff) {
        if (!DIFFICULTY[diff]) return;
        if (diff === difficulty) return;
        difficulty = diff;
        try { localStorage.setItem('typing.difficulty', diff); } catch (e) {}
        updateDifficultyUI();
        const lesson = state.activeLesson;
        if (lesson && !lesson.isChallenge && (lesson.isLearn || typeof state.currentLessonIndex === 'number')) {
            // Apply instantly: re-render the current lesson/step with the new
            // difficulty's text pool and targets — no page reload needed.
            startLesson(lesson);
        }
        const line = diff === 'extreme' ? 'EXTREME mode! 4x speed, near-perfect accuracy. Good luck. 💀' : diff === 'hard' ? 'Hard mode! Roar some speed! 🔥' : diff === 'easy' ? 'Easy does it. 🌱' : "Let's type! 🌿";
        buddySay(line, 2500);
    }

    function renderProgress(p) {
        if (!p) return;
        const passedCount = Object.entries(p.per_lesson || {}).filter(([k, e]) => k !== '-1' && k !== '-3' && k !== '-2' && e.passed).length;
        pwStreak.textContent = `${p.streak_days || 0}d`;
        pwBest.textContent = p.best_wpm ? `${p.best_wpm} WPM` : '—';
        pwPassed.textContent = `${passedCount}/${lessons.length}`;
        pwTime.textContent = formatDuration(p.total_practice_seconds || 0);
        // Level badge (server sends level; fall back to client-side calc for guests).
        const lvl = p.level || levelFor(p.best_wpm || 0);
        if (lvl && levelNameEl) {
            levelNameEl.textContent = lvl.name;
            levelIconEl.className = 'fas ' + lvl.icon;
            levelNextEl.textContent = lvl.next ? `→ ${lvl.next} WPM` : '→ MAX';
            if (lastLevelName && lastLevelName !== lvl.name) {
                showToast(`Level up! You're now a ${lvl.name}!`, 'success');
                gemmaReact('levelup', { level: lvl.name });
            }
            lastLevelName = lvl.name;
        }
        // Mirror level into the history drawer + render recent mission history.
        if (lvl && historyLevelName) {
            historyLevelName.textContent = lvl.name;
            if (historyLevelIcon) historyLevelIcon.className = 'fas ' + lvl.icon;
        }
        renderHistory(p.recent);
        // Mark passed lessons in the target line (skip challenges).
        const lesson = state.activeLesson || lessons[state.currentLessonIndex];
        if (lesson && !lesson.isChallenge) {
            const entry = (p.per_lesson || {})[String(state.currentLessonIndex)];
            const eff = effectiveTargets(lesson);
            lessonTargetsEl.innerHTML = `Targets: <b>${eff.wpm} WPM</b> | <b>${eff.acc}% ACC</b>` +
                (entry && entry.passed ? ' &nbsp;<span class="passed-mark"><i class="fas fa-check"></i> Passed</span>' : '');
        }
    }

    function renderHistory(recent) {
        if (!historyList) return;
        if (!recent || !recent.length) {
            historyList.innerHTML = '<div class="history-empty">No missions yet — start typing!</div>';
            return;
        }
        historyList.innerHTML = recent.map(r => {
            let title = r.lesson_title;
            if (!title) {
                const i = r.lesson_index;
                title = i >= 0 ? ('Mission ' + (i + 1)) : (i === -1 ? 'Challenge' : (i === -2 ? 'Daily' : 'Learn step'));
            }
            const wpm = r.wpm || 0;
            const acc = Math.round(r.accuracy || 0);
            const passed = !!r.passed;
            let when = '';
            if (r.created_at) when = String(r.created_at).replace('T', ' ').slice(0, 16);
            const esc = String(title).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));
            return `<div class="history-item">
                <div class="hi-top">
                    <span class="hi-title" title="${esc}">${esc}</span>
                    <span class="hi-badge ${passed ? 'pass' : 'fail'}">${passed ? '✓' : '✗'}</span>
                </div>
                <div class="hi-meta"><span>${wpm} WPM · ${acc}%</span><span>${when}</span></div>
            </div>`;
        }).join('');
    }

    async function loadProgress() {
        const user = currentUserId();
        if (!user) { renderProgress(localProgress()); return; }
        try {
            const data = await api(`/api/progress?user=${encodeURIComponent(user)}`, { timeout: 8000 });
            apiAvailable = true;
            renderProgress(data);
        } catch (e) {
            apiAvailable = false;
            renderProgress(localProgress());
        }
    }

    async function askCoach() {
        const user = currentUserId();
        coachModal.classList.remove('hidden');
        coachResponseEl.className = '';
        coachResponseEl.innerHTML = 'Analyzing your progress<span class="coach-dots"></span>';
        coachMetaEl.textContent = '';
        coachBtn.disabled = true;
        try {
            const data = await api('/api/coach', { method: 'POST', body: JSON.stringify({ user: user || 'guest' }), timeout: 120000 });
            coachResponseEl.textContent = data.tips;
            coachMetaEl.textContent = `Spoken by Tom — your stats never leave this machine.`;
            gemmaSpeak(data.tips, { duration: Math.min(20000, 3000 + data.tips.length * 55) });
        } catch (e) {
            coachResponseEl.className = 'error';
            coachResponseEl.textContent = (e.message === 'Failed to fetch')
                ? 'Cannot reach the typing server. Start it with ./run.sh and try again.'
                : `Coach error: ${e.message}`;
        } finally {
            coachBtn.disabled = false;
        }
    }

    // ============ Jungle buddies: Roary the lion & Bo the warthog ============
    const BUDDY_LINES = {
        greet: ["A soft hello, friend. Welcome to the jungle.", "Bo says hi... let's type together, nice and calm.", "A new adventure awaits, whenever you're ready.", "Roary & Bo are here to type with you, gently."],
        cheer: ["That was beautiful typing, friend.", "Bo is doing a little happy wiggle!", "You're a jungle typing legend!", "Well done — that was brilliant!", "The whole savanna is quietly proud of you."],
        encourage: ["Almost! Roary believes in you!", "Bo tripped too — try once more!", "Every typo is just a bump on the trail!", "You've got this, friend. Go again!", "Shake it off — the jungle roots for you!"],
        mission: ["New mission, buddy!", "Onward to the next adventure!", "Bo packed his snacks. Let's move!", "Roary spotted our next challenge!"],
        go: ["Type it out, at your own pace.", "Show them those typing skills, gently.", "Ready when you are.", "Let's go, nice and steady."],
        tickle: ["Hehe, that tickles!", "Roary says: keep typing!", "Bo likes you!", "Less tickling, more typing!"],
        bo: ["Bo says hi... softly. Shall we type together?", "Bo is rooting for you, very quietly.", "Bo waddled all this way just to cheer you on.", "Bo believes in you. Gently, one keystroke at a time.", "Bo says: no rush, friend. Typing is nice and slow.", "Bo tripped over a root... he's okay, really. Let's keep going softly."]
    };
    function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

    let buddyBubbleTimeout;
    function buddySay(text, duration = 4500) {
        const bubble = document.getElementById('buddy-speech');
        if (!bubble) return;
        bubble.textContent = text;
        bubble.classList.remove('hidden');
        bubble.style.animation = 'none';
        void bubble.offsetWidth; // restart the pop animation
        bubble.style.animation = '';
        clearTimeout(buddyBubbleTimeout);
        if (duration) buddyBubbleTimeout = setTimeout(() => bubble.classList.add('hidden'), duration);
    }

    function buddyCelebrate() {
        const panel = document.getElementById('buddy-panel');
        if (!panel) return;
        panel.classList.remove('sad');
        panel.classList.add('celebrating');
        const cheer = pick(BUDDY_LINES.cheer);
        buddySay(cheer, 5000);
        roarSpeak(cheer);
        confettiBurst();
        clearTimeout(panel._celT);
        panel._celT = setTimeout(() => panel.classList.remove('celebrating'), 4500);
    }

    function buddyEncourage() {
        const panel = document.getElementById('buddy-panel');
        if (!panel) return;
        panel.classList.remove('celebrating');
        panel.classList.add('sad');
        const enc = pick(BUDDY_LINES.encourage);
        buddySay(enc, 5000);
        roarSpeak(enc);
        clearTimeout(panel._sadT);
        panel._sadT = setTimeout(() => panel.classList.remove('sad'), 4500);
    }

    function confettiBurst(count = 90) {
        const zone = document.getElementById('confetti-zone');
        if (!zone) return;
        const colors = ['#98c379', '#61afef', '#e06c75', '#e5c07b', '#c678dd', '#56b6c2'];
        for (let i = 0; i < count; i++) {
            const p = document.createElement('div');
            p.className = 'confetti-piece';
            p.style.left = (Math.random() * 100) + 'vw';
            p.style.background = colors[Math.floor(Math.random() * colors.length)];
            p.style.animationDuration = (2 + Math.random() * 2) + 's';
            p.style.animationDelay = (Math.random() * 0.6) + 's';
            p.style.transform = `rotate(${Math.random() * 360}deg)`;
            if (Math.random() < 0.35) p.style.borderRadius = '50%';
            zone.appendChild(p);
            setTimeout(() => p.remove(), 5200);
        }
    }

    // Mission briefing shown between lessons
    let pendingMissionIndex = 0;
    function showMissionBriefing(nextIndex) {
        const modal = document.getElementById('mission-modal');
        if (nextIndex >= lessons.length) {
            loadLesson(nextIndex); // course-complete screen
            buddyCelebrate();
            return;
        }
        const lesson = lessons[nextIndex];
        pendingMissionIndex = nextIndex;
        const earned = (getStarMap()[String(nextIndex)] || 0);
        const starStr = earned ? ' ' + '★'.repeat(earned) + '☆'.repeat(3 - earned) : '';
        document.getElementById('mission-title').innerHTML = lesson.title + (earned ? `<span style="color:#e5c07b;font-size:0.9em;">${starStr}</span>` : '');
        document.getElementById('mission-quest').textContent = lesson.quest || 'Type the passage to complete the mission!';
        const effB = effectiveTargets(lesson);
        document.getElementById('mission-targets').innerHTML = `Target: <b>${effB.wpm} WPM</b> &nbsp;·&nbsp; <b>${effB.acc}% accuracy</b>`;
        modal.classList.remove('hidden');
        inputFieldEl.blur();
        buddySay(pick(BUDDY_LINES.mission), 3000);
        confettiBurst(40);
    }

    // ---- Star ratings (per lesson, stored locally) ----
    function starsKey() { return 'typing.stars'; }
    function getStarMap() { try { return JSON.parse(localStorage.getItem(starsKey())) || {}; } catch (e) { return {}; } }
    function saveStars(n) {
        const al = state.activeLesson;
        if (al && (al.isChallenge || al.isLearn)) return; // no stars for challenges / learn steps
        const map = getStarMap();
        const idx = String(state.currentLessonIndex);
        map[idx] = Math.max(map[idx] || 0, n);
        try { localStorage.setItem(starsKey(), JSON.stringify(map)); } catch (e) {}
    }
    function renderStars(n) {
        if (!resultsStarsEl) return;
        let html = '';
        for (let i = 0; i < 3; i++) html += `<span class="${i < n ? 'star-earned' : 'star-empty'}">★</span>`;
        resultsStarsEl.innerHTML = html;
    }

    // ---- Badges / achievements ----
    const BADGES = [
        { id: 'first', emoji: '🌱', name: 'First Steps', desc: 'Finish your first mission', test: p => (p.total_sessions || 0) >= 1 },
        { id: 'speed', emoji: '⚡', name: 'Speed Demon', desc: 'Reach 40+ WPM', test: p => (p.best_wpm || 0) >= 40 },
        { id: 'sharp', emoji: '🎯', name: 'Sharpshooter', desc: 'Hit 98%+ accuracy', test: p => (p.best_accuracy || 0) >= 98 },
        { id: 'combo', emoji: '🔥', name: 'Combo King', desc: 'Reach a 30-key combo', test: () => maxCombo >= 30 },
        { id: 'streak', emoji: '📅', name: 'On a Roll', desc: 'Practice 3 days in a row', test: p => (p.streak_days || 0) >= 3 },
        { id: 'explorer', emoji: '🗺️', name: 'Explorer', desc: 'Pass 4 missions', test: p => countPassed(p) >= 4 },
        { id: 'champion', emoji: '👑', name: 'Jungle Champion', desc: 'Pass every mission', test: p => countPassed(p) >= lessons.length },
        { id: 'challenge', emoji: '🏆', name: 'Fearless', desc: 'Beat a Tom challenge', test: () => challengesWon >= 1 },
    ];
    function countPassed(p) {
        return Object.entries((p && p.per_lesson) || {}).filter(([k, e]) => k !== '-1' && k !== '-3' && k !== '-2' && e.passed).length;
    }
    function getBadges() { try { return JSON.parse(localStorage.getItem('typing.badges')) || []; } catch (e) { return []; } }
    function checkBadges(progress) {
        const owned = getBadges();
        let newly = null;
        for (const b of BADGES) {
            if (owned.includes(b.id)) continue;
            let ok = false;
            try { ok = !!b.test(progress); } catch (e) { ok = false; }
            if (ok) {
                owned.push(b.id);
                newly = newly || [];
                newly.push(b);
            }
        }
        if (newly) {
            try { localStorage.setItem('typing.badges', JSON.stringify(owned)); } catch (e) {}
            const b = newly[0];
            showToast(`Badge unlocked: ${b.emoji} ${b.name}!`, 'success');
            buddySay(`You earned the ${b.name} badge! ${b.emoji}`, 4000);
            confettiBurst(60);
            playBadgeSound();
            speak(`Badge unlocked! ${b.name}`);
        }
    }
    function renderBadges() {
        if (!badgesGrid) return;
        const owned = getBadges();
        badgesGrid.innerHTML = BADGES.map(b => `
            <div class="badge-card ${owned.includes(b.id) ? 'unlocked' : ''}">
                <span class="badge-emoji">${b.emoji}</span>
                <span class="badge-name">${owned.includes(b.id) ? b.name : '???'}</span>
                <span class="badge-desc">${b.desc}</span>
            </div>`).join('');
    }

    // ---- Jungle Trail mission map ----
    function renderMap() {
        const trail = document.getElementById('map-trail');
        if (!trail) return;
        const stars = getStarMap();
        trail.innerHTML = lessons.map((l, i) => {
            const earned = stars[String(i)] || 0;
            const starStr = '★'.repeat(earned) + '☆'.repeat(3 - earned);
            return `<button class="map-stop ${earned === 3 ? 'all-stars' : ''}" data-idx="${i}">
                <span class="map-node">${i + 1}</span>
                <span class="map-info">
                    <span class="map-title">${l.title}</span>
                    <span class="map-stars">${starStr}</span>
                </span>
            </button>`;
        }).join('');
        trail.querySelectorAll('.map-stop').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = parseInt(btn.dataset.idx, 10);
                document.getElementById('map-modal').classList.add('hidden');
                showMissionBriefing(idx);
            });
        });
    }

    // ---- Learn mode: step-by-step, key-by-key curriculum (home row → expanding) ----
    const CURRICULUM = [
        {
            title: 'First Keys — A S D F',
            keys: ['KeyA', 'KeyS', 'KeyD', 'KeyF'],
            fingers: 'Welcome, beginner! Rest your fingers on <b>A S D F</b>. One finger per key. Tap slowly — no rush at all!',
            text: 'aaa sss ddd fff, sad dad, fad, gas, add, sad fad, dad adds',
            targetWpm: 8, targetAcc: 89,
        },
        {
            title: 'Right Home Row — H J K L ;',
            keys: ['KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon'],
            fingers: '<b>H</b>=right index · <b>J</b>=right index · <b>K</b>=right middle · <b>L</b>=right ring · <b>;</b>=right pinky. Your right hand mirrors the left.',
            text: 'ask a lad, all falls, a flask, hall, lash, half, had a lass, jkl;, hjk l;',
            targetWpm: 16, targetAcc: 94,
        },
        {
            title: 'Full Home Row + Space',
            keys: ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'Space'],
            fingers: 'Both hands on the home row. Use your <b>thumbs</b> for the space bar. Mix left and right keys smoothly.',
            text: 'a sad lad asks, add a flask, fall, gash, lash, sad lads, all falls, a flask, a gash',
            targetWpm: 19, targetAcc: 96,
        },
        {
            title: 'Top Row — Left (Q W E R T)',
            keys: ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT'],
            fingers: '<b>Q</b>=pinky · <b>W</b>=ring · <b>E</b>=middle · <b>R</b>=index · <b>T</b>=index. Reach up with one finger, then return home.',
            text: 'west wet tree, are eat rest, water, treat, a wet west, are we? rest, tree',
            targetWpm: 19, targetAcc: 96,
        },
        {
            title: 'Top Row — Right (Y U I O P)',
            keys: ['KeyY', 'KeyU', 'KeyI', 'KeyO', 'KeyP'],
            fingers: '<b>Y</b>=index · <b>U</b>=index · <b>I</b>=middle · <b>O</b>=ring · <b>P</b>=pinky. The right hand reaches up to the top row.',
            text: 'you are a typist, your quiet quote, poetry, output, toys, you, your, quiet',
            targetWpm: 22, targetAcc: 97,
        },
        {
            title: 'Bottom Row — Left (Z X C V B)',
            keys: ['KeyZ', 'KeyX', 'KeyC', 'KeyV', 'KeyB'],
            fingers: '<b>Z</b>=pinky · <b>X</b>=ring · <b>C</b>=middle · <b>V</b>=index · <b>B</b>=index. Reach down, then snap back home.',
            text: 'exactly, civic, verb, box, vex, buzz, jazz, text, a brave civet, exact box',
            targetWpm: 22, targetAcc: 97,
        },
        {
            title: 'Bottom Row — Right (N M , . /)',
            keys: ['KeyN', 'KeyM', 'Comma', 'Period', 'Slash'],
            fingers: '<b>N</b>=index · <b>M</b>=index · <b>,</b>=middle · <b>.</b>=ring · <b>/</b>=pinky. You now cover the whole keyboard.',
            text: 'and a man, many names, moment, command, connect, number, mince, connect',
            targetWpm: 24, targetAcc: 98,
        },
        {
            title: 'Numbers & Symbols',
            keys: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0'],
            fingers: 'Use the correct finger for each number-row key. Try typing the numbers without looking down!',
            text: '123 456 789 0, call 555, 2026, #42, $18.75, 9:30 AM, 1-2-3',
            targetWpm: 19, targetAcc: 94,
        },
        {
            title: 'Review — Pangrams & Flow',
            keys: [],
            fingers: 'You know every key! Now build rhythm and flow. Eyes on the screen, not the keyboard.',
            text: 'the quick brown fox jumps over the lazy dog. Pack my box with five dozen liquor jugs. How vexingly quick daft zebras jump!',
            targetWpm: 40, targetAcc: 99,
        },
    ];

    const learnBanner = document.getElementById('learn-banner');
    const learnState = { active: false, step: 0 };

    function learnCompleted() { try { return JSON.parse(localStorage.getItem('typing.learn')) || []; } catch (e) { return []; } }
    function markLearnDone(step) {
        const done = learnCompleted();
        if (!done.includes(step)) { done.push(step); try { localStorage.setItem('typing.learn', JSON.stringify(done)); } catch (e) {} }
    }
    function highlightLearnKeys(keys) {
        clearLearnKeys();
        (keys || []).forEach(code => {
            const el = document.querySelector(`.key[data-key="${code}"]`);
            if (el) el.classList.add('learn-key');
        });
    }
    function clearLearnKeys() {
        document.querySelectorAll('.key.learn-key').forEach(el => el.classList.remove('learn-key'));
    }
    function loadLearnStep(step) {
        if (step < 0 || step >= CURRICULUM.length) return;
        learnState.step = step;
        const c = CURRICULUM[step];
        document.getElementById('learn-step-label').textContent = `Step ${step + 1} of ${CURRICULUM.length}`;
        document.getElementById('learn-title').textContent = c.title;
        document.getElementById('learn-fingers').innerHTML = c.fingers;
        document.getElementById('learn-prev-btn').disabled = (step === 0);
        document.getElementById('learn-next-btn').disabled = (step === CURRICULUM.length - 1);
        learnBanner.classList.remove('hidden');
        highlightLearnKeys(c.keys);
        startLesson({
            title: `📚 Step ${step + 1}: ${c.title}`,
            text: c.text,
            targetWpm: c.targetWpm,
            targetAcc: c.targetAcc,
            isLearn: true,
            learnStep: step,
        });
        inputFieldEl.focus();
    }
    function enterLearn(step) {
        learnState.active = true;
        loadLearnStep(typeof step === 'number' ? step : 0);
    }
    function learnNext() {
        if (learnState.step < CURRICULUM.length - 1) loadLearnStep(learnState.step + 1);
    }
    function learnPrev() { if (learnState.step > 0) loadLearnStep(learnState.step - 1); }
    function exitLearn() {
        learnState.active = false;
        learnBanner.classList.add('hidden');
        clearLearnKeys();
        loadLesson(0);
    }
    // Resume at the first step the learner hasn't completed yet.
    function learnStartStep() {
        const done = learnCompleted();
        for (let i = 0; i < CURRICULUM.length; i++) { if (!done.includes(i)) return i; }
        return 0;
    }

    // ---- Voice engine (browser speech synthesis, toggleable) ----
    let buddyVoiceOn = true;
    try { buddyVoiceOn = localStorage.getItem('typing.voice') !== 'off'; } catch (e) {}

    // Voices load asynchronously in most browsers; cache them when ready.
    let cachedVoices = [];
    function refreshVoices() {
        if (!('speechSynthesis' in window)) return;
        const v = window.speechSynthesis.getVoices();
        if (v && v.length) cachedVoices = v;
    }
    if ('speechSynthesis' in window) {
        refreshVoices();
        window.speechSynthesis.onvoiceschanged = refreshVoices;
    }
    function pickVoice() {
        if (!cachedVoices.length) refreshVoices();
        const en = cachedVoices.filter(v => /^en/i.test(v.lang || ''));
        const pool = en.length ? en : cachedVoices;
        // Tom's voice: MALE voices only. David first, then other known male
        // voices. If nothing male is installed, return null so speakRobust()
        // falls back to the server's soft man's voice.
        const male = v => /david|daniel|guy|male|ryan|fred|alex|arthur|jorge|diego|james|george/i.test(v.name || '');
        const pick = pool.find(v => /david/i.test(v.name || '')) || pool.find(male);
        return pick || null;
    }
    // Robust speak: pick a real voice, set lang, resume (Chrome pause bug), cancel-then-speak.
    let currentServerAudio = null;
    // Smoothness queue: server TTS fetches arrive out of order (cache hits are
    // instant, cold synthesis takes seconds). Queue them, play one at a time,
    // and drop stale lines that waited too long so Tom never talks over
    // himself or comments on something that already happened.
    const tomSpeechQueue = [];
    let tomPlaying = false;
    let tomGeneration = 0;
    function tomStopSpeech() {
        tomGeneration++;                    // invalidate in-flight fetches + queued lines
        tomSpeechQueue.length = 0;
        if (currentServerAudio) { try { currentServerAudio.pause(); } catch (e) {} currentServerAudio = null; }
        tomPlaying = false;
    }
    function tomPlayNext() {
        if (tomPlaying) return;
        const item = tomSpeechQueue.shift();
        if (!item) { tomPlaying = false; return; }
        tomPlaying = true;
        fetch(API_BASE + '/api/say', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(Object.assign(
                { text: String(item.text).slice(0, 600) },
                item.voice ? { voice: item.voice } : {},
                item.speed ? { speed: item.speed } : {},
                item.pitch != null ? { pitch: item.pitch } : {},
            )),
        })
            .then(r => { if (!r.ok) throw new Error('say ' + r.status); return r.blob(); })
            .then(blob => {
                if (item.gen !== tomGeneration) { tomPlayNext(); return; }   // stale, skip
                const url = URL.createObjectURL(blob);
                const audio = new Audio(url);
                currentServerAudio = audio;
                audio.play().catch(() => {});
                audio.onended = () => { URL.revokeObjectURL(url); if (currentServerAudio === audio) currentServerAudio = null; tomPlaying = false; tomPlayNext(); };
                audio.onerror = () => { tomPlaying = false; tomPlayNext(); };
            })
            .catch(() => { if (item.gen === tomGeneration) { tomPlaying = false; tomPlayNext(); } });
    }
    function playServerSpeech(text, opts) {
        opts = opts || {};
        tomSpeechQueue.push({ text: text, gen: tomGeneration, voice: opts.voice || null, speed: opts.speed || null, pitch: opts.pitch != null ? opts.pitch : null });
        tomPlayNext();
    }
    // Roary the lion speaks in a soft man's voice — calm, warm and kind.
    // pitch 1.0 matches the reference voice exactly; slightly under for calm.
    function roarSpeak(text) {
        playServerSpeech(text, { voice: "ryan", engine: "kokoro", speed: 0.95, pitch: 1.0 });
    }
    // Bo the warthog speaks in the same soft man's voice, a touch gentler.
    function boSpeak(text) {
        playServerSpeech(text, { voice: "ryan", engine: "kokoro", speed: 0.9, pitch: 1.0 });
    }
    function speakRobust(text, opts) {
        opts = opts || {};
        if (!buddyVoiceOn) return false;
        if (opts.roar) { roarSpeak(text); return true; }
        // Prefer a native browser voice when one exists (instant + natural),
        // unless the caller explicitly asks for the soft server voice.
        // Only male voices here — a female voice would break the "man's voice" rule.
        const v = (!opts.engine && 'speechSynthesis' in window) ? pickVoice() : null;
        if (v) {
            try {
                tomStopSpeech();   // queued server audio would talk over this
                const synth = window.speechSynthesis;
                synth.cancel();
                const u = new SpeechSynthesisUtterance(text);
                u.voice = v; u.lang = v.lang;
                u.rate = opts.rate != null ? opts.rate : 1.05;
                // Clamp pitch so the voice never sounds feminine.
                u.pitch = Math.min(1.0, opts.pitch != null ? opts.pitch : 0.9);
                u.volume = opts.volume != null ? opts.volume : 0.95;
                synth.resume();
                synth.speak(u);
                return true;
            } catch (e) { /* fall through to server TTS */ }
        }
        // Fallback: server-side TTS with the soft man's voice (no browser voices).
        return playServerSpeech(text, { engine: "kokoro", speed: 0.9, pitch: 1.0 });
    }

    // Tom only speaks when clicked - no automatic greetings.
    const TOM_GREETING = "Hi, I\'m Tom! Click me anytime and I\'ll talk.";

    function tomSpeakGreeting() {
        const bubble = document.getElementById('gemma-bubble');
        if (bubble) {
            bubble.textContent = TOM_GREETING;
            bubble.classList.remove('hidden');
        }
        speakRobust(TOM_GREETING, { rate: 0.92, pitch: 0.8, volume: 0.95 });
    }

    function speak(text) { speakRobust(text, { rate: 0.98, pitch: 0.85 }); }

    // ---- Gemma: the vocal AI coach that follows your progress ----
    const gemmaCompanion = document.getElementById('gemma-companion');
    const gemmaBubble = document.getElementById('gemma-bubble');
    let gemmaBubbleTimeout = null;
    let lastGemmaSpoke = 0;
    let lastWpmMilestone = 0;
    let accWarned = false;

    // Gemma has her own voice: a touch higher and clearer than the buddies.
    function gemmaSpeak(text, opts) {
        opts = opts || {};
        if (gemmaBubble) {
            gemmaBubble.textContent = text;
            gemmaBubble.classList.remove('hidden');
            clearTimeout(gemmaBubbleTimeout);
            gemmaBubbleTimeout = setTimeout(() => gemmaBubble.classList.add('hidden'), opts.duration || 5200);
        }
        if (gemmaCompanion) {
            gemmaCompanion.classList.add('speaking');
            clearTimeout(gemmaCompanion._speakT);
            gemmaCompanion._speakT = setTimeout(() => gemmaCompanion.classList.remove('speaking'), opts.duration || 5200);
        }
        if (opts.speak !== false) {
            speakRobust(text, { rate: 0.98, pitch: 0.85, volume: 0.95 });
        }
    }

    // Rate-limit reactive chatter so Gemma doesn't talk over herself.
    function gemmaCanReact(minIntervalMs) {
        const now = Date.now();
        if (now - lastGemmaSpoke < (minIntervalMs || 9000)) return false;
        lastGemmaSpoke = now;
        return true;
    }

    function pickGemma(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

    function liveWpm() { return parseInt(wpmEl.textContent) || 0; }
    function liveAcc() { return parseInt(accuracyEl.textContent) || 100; }

    // The heart of "Gemma follows your progress": react to real events, in her own voice.
    function gemmaReact(kind, data) {
        data = data || {};
        let line = null;
        let important = false;
        switch (kind) {
            case 'combo':
                if (data.n >= 10) line = pickGemma([
                    `${data.n} in a row — brilliant!`,
                    `Combo of ${data.n}! You're on fire!`,
                    `${data.n} perfect keys straight!`,
                ]);
                break;
            case 'record':
                line = `New personal best! ${data.wpm} words per minute!`;
                important = true;
                break;
            case 'levelup':
                line = `Level up! You're a ${data.level} now!`;
                important = true;
                break;
            case 'wpm':
                line = pickGemma([
                    `Cruising at ${data.wpm} words per minute!`,
                    `${data.wpm} WPM — great pace!`,
                    `You're hitting ${data.wpm} words per minute!`,
                ]);
                break;
            case 'accuracy':
                line = `Slow and steady — let's bring that accuracy back up.`;
                break;
            case 'streak':
                line = `${data.days} days in a row! Keep the streak alive!`;
                important = true;
                break;
            default:
                return;
        }
        if (!line) return;
        if (!important && !gemmaCanReact()) return;  // reactive comments are rate-limited
        gemmaSpeak(line);
    }

    // ---- Tom reacts to typos and corrections ----
    let lastTomTypo = 0, lastTomFix = 0;
    let lastTomLine = -1;
    function pickTomLine(arr) {
        if (arr.length === 1) return arr[0];
        let i;
        do { i = Math.floor(Math.random() * arr.length); } while (i === lastTomLine);
        lastTomLine = i;
        return arr[i];
    }
    function tomReact(kind) {
        const now = Date.now();
        if (kind === 'typo') {
            if (now - lastTomTypo < 15000) return;   // max one nag per 15s: smooth, not naggy
            lastTomTypo = now;
            const lines = [
                "Whoops!",
                "Small slip — fix it!",
                "Backspace fixes it.",
                "No worries, just fix it.",
            ];
            gemmaSpeak(pickTomLine(lines), { duration: 3000 });
        } else if (kind === 'fixed') {
            if (now - lastTomFix < 15000) return;
            lastTomFix = now;
            const lines = [
                "Nice fix!",
                "Back on track!",
                "Clean edit!",
                "Good correction!",
            ];
            gemmaSpeak(pickTomLine(lines), { duration: 2500 });
        }
    }

    // Called from updateStats(): watch WPM milestones + accuracy dips in real time.
    function gemmaFollowProgress() {
        const wpm = liveWpm();
        const acc = liveAcc();
        const milestone = Math.floor(wpm / 10) * 10;
        if (milestone >= 20 && milestone > lastWpmMilestone) {
            lastWpmMilestone = milestone;
            gemmaReact('wpm', { wpm: milestone });
        }
        if (!accWarned && state.input.length > 25 && acc < 85) {
            accWarned = true;
            gemmaReact('accuracy');
        }
    }

    function updateSoundBtn() {
        const btn = document.getElementById('sound-btn');
        if (!btn) return;
        const icon = btn.querySelector('i');
        icon.className = buddyVoiceOn ? 'fas fa-volume-high' : 'fas fa-volume-xmark';
        btn.classList.toggle('muted', !buddyVoiceOn);
    }

    // ---- Daily Jungle Challenge ----
    const dailyBtn = document.getElementById('daily-btn');
    async function startChallenge() {
        const user = currentUserId();
        const btn = challengeBtn;
        btn.disabled = true;
        const orig = btn.innerHTML;
        btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Tom…';
        try {
            const data = await api('/api/challenge', { method: 'POST', body: JSON.stringify({ user: user || 'guest' }), timeout: 90000 });
            const c = data.challenge;
            state.currentLessonIndex = -1;
            startLesson({
                title: '🎯 ' + c.title,
                text: c.text,
                targetWpm: c.target_wpm,
                targetAcc: c.target_acc,
                isChallenge: true,
                note: c.note,
                difficulty: c.difficulty,
            });
            // Show difficulty + Gemma's note under the targets.
            lessonTargetsEl.innerHTML = `Targets: <b>${c.target_wpm} WPM</b> | <b>${c.target_acc}% ACC</b> &nbsp;·&nbsp; <span style="text-transform:capitalize;opacity:.8">${c.difficulty || 'medium'}</span>` +
                (c.note ? `<div style="font-size:.85rem;opacity:.75;margin-top:.3rem">${c.note}</div>` : '');
            buddySay("A challenge just for you! Show me what you've got!", 3000);
        } catch (e) {
            showToast(e.message === 'Failed to fetch' ? 'Cannot reach the typing server.' : `Challenge error: ${e.message}`, 'error');
        } finally {
            btn.disabled = false;
            btn.innerHTML = orig;
        }
    }
    async function startDaily() {
        const user = currentUserId();
        if (!user) { showAuthModal('login'); showToast('Log in or create an account to save your daily streak!', 'error'); return; }
        dailyBtn.disabled = true;
        const orig = dailyBtn.innerHTML;
        dailyBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Daily';
        try {
            const data = await api('/api/daily', { method: 'POST', body: JSON.stringify({ user }), timeout: 90000 });
            const c = data.challenge;
            state.currentLessonIndex = -2;
            startLesson({
                title: '🌟 ' + c.title,
                text: c.text,
                targetWpm: c.target_wpm,
                targetAcc: c.target_acc,
                isChallenge: true,   // reuse challenge flow (hides Next, allows retry)
                isDaily: true,
            });
            buddySay(data.cached ? "Back for today's challenge? Let's roar!" : "A brand-new challenge for today! Give it your best!", 3000);
        } catch (e) {
            showToast(e.message === 'Failed to fetch' ? 'Cannot reach the typing server.' : `Daily error: ${e.message}`, 'error');
        } finally {
            dailyBtn.disabled = false;
            dailyBtn.innerHTML = orig;
        }
    }

    function updateUserBadge() {
        const user = currentUserId();
        let guest = false;
        try { guest = localStorage.getItem('typing.guest') === '1'; } catch (e) {}
        if (user) {
            userBadge.style.display = 'inline-flex';
            userBadgeName.textContent = user;
        } else if (guest) {
            userBadge.style.display = 'inline-flex';
            userBadgeName.textContent = 'Guest · log in';
        } else {
            userBadge.style.display = 'none';
        }
    }

    function showAuthModal(mode) {
        const isRegister = mode === 'register';
        authTitle.textContent = isRegister ? 'Create Account' : 'Log In';
        authSub.textContent = isRegister
            ? 'Pick a username and password. Your progress is saved to your account.'
            : 'Log in to sync your progress, or create an account.';
        authLoginBtn.textContent = isRegister ? 'Create Account' : 'Log In';
        authLoginBtn.dataset.mode = mode;
        authError.classList.add('hidden');
        authError.textContent = '';
        userModal.classList.remove('hidden');
        setTimeout(() => authUsername.focus(), 50);
    }

    function authErrorMessage(msg) {
        authError.textContent = msg;
        authError.classList.remove('hidden');
    }

    async function submitAuth() {
        const mode = authLoginBtn.dataset.mode || 'login';
        const username = authUsername.value.trim();
        const password = authPassword.value;
        if (!username || !password) { authErrorMessage('Please enter a username and password.'); return; }
        authLoginBtn.disabled = true;
        try {
            const endpoint = mode === 'register' ? '/api/register' : '/api/login';
            const data = await api(endpoint, { method: 'POST', body: JSON.stringify({ username, password }) });
            setAuth(data.user, data.token);
            try { localStorage.removeItem('typing.guest'); } catch (e) {}
            userModal.classList.add('hidden');
            authPassword.value = '';
            updateUserBadge();
            loadProgress();
            buddySay(`Welcome, ${data.user}! Let's type!`, 3000);
            inputFieldEl.focus();
        } catch (e) {
            authErrorMessage(e.message === 'Failed to fetch' ? 'Cannot reach the typing server.' : e.message);
        } finally {
            authLoginBtn.disabled = false;
        }
    }

    function continueAsGuest() {
        try { localStorage.setItem('typing.guest', '1'); } catch (e) {}
        userModal.classList.add('hidden');
        updateUserBadge();
        inputFieldEl.focus();
    }

    function logout() {
        const tok = authToken();
        clearAuth();
        try { localStorage.removeItem('typing.guest'); } catch (e) {}
        updateUserBadge();
        if (tok) { try { fetch(API_BASE + '/api/logout', { method: 'POST', headers: { 'X-Token': tok } }); } catch (e) {} }
        renderProgress(localProgress());
        showAuthModal('login');
    }

    let authExpiredHandled = false;
    function handleAuthExpired() {
        if (authExpiredHandled) return;
        authExpiredHandled = true;
        clearAuth();
        updateUserBadge();
        showAuthModal('login');
        showToast('Session expired — please log in again.', 'error');
        setTimeout(() => { authExpiredHandled = false; }, 1500);
    }

    function anyModalOpen() {
        return !resultsModal.classList.contains('hidden') ||
               !coachModal.classList.contains('hidden') ||
               !userModal.classList.contains('hidden');
    }
    // ==============================================================================

    function handleKeyDown(e) {
        if (isGamePaused) return;
        const missionModalEl = document.getElementById('mission-modal');
        if (missionModalEl && !missionModalEl.classList.contains('hidden')) { e.preventDefault(); if (e.key === 'Enter' || e.code === 'Space') document.getElementById('mission-start-btn').click(); return; }
        const mapModalEl = document.getElementById('map-modal');
        if (mapModalEl && !mapModalEl.classList.contains('hidden')) { e.preventDefault(); if (e.key === 'Escape') mapModalEl.classList.add('hidden'); return; }
        if (typeof badgesModal !== 'undefined' && badgesModal && !badgesModal.classList.contains('hidden')) { e.preventDefault(); if (e.key === 'Escape') badgesModal.classList.add('hidden'); return; }
        if (!userModal.classList.contains('hidden')) { if (e.key === 'Enter') { e.preventDefault(); authLoginBtn.click(); } return; }
        if (!coachModal.classList.contains('hidden')) { e.preventDefault(); if (e.key === 'Escape' || e.key === 'Enter' || e.code === 'Space') coachCloseBtn.click(); return; }
        if (!resultsModal.classList.contains('hidden')) { e.preventDefault(); if (e.key === 'Enter' && !nextLessonBtn.classList.contains('hidden')) nextLessonBtn.click(); else if (e.key === ' ' || e.code === 'Space' || e.key === 'Tab') tryAgainBtn.click(); return; }
        // Safety net: if focus drifted (e.g. after closing Coach), pull it back so typing always lands.
        // But never steal focus from a modal's input fields (custom-text textarea,
        // coach box, etc.) or from any open modal — otherwise typing in them is impossible.
        const ae = document.activeElement;
        const inFormField = ae && (ae.tagName === 'TEXTAREA' || ae.tagName === 'INPUT' || ae.isContentEditable);
        const anyModalOpen = ['mission-modal', 'map-modal', 'custom-modal', 'pit-modal', 'coach-modal', 'results-modal', 'user-modal', 'badges-modal']
            .some(id => { const m = document.getElementById(id); return m && !m.classList.contains('hidden'); });
        if (!inFormField && !anyModalOpen && ae !== inputFieldEl) inputFieldEl.focus();
        if (e.key === 'Tab' && document.activeElement === inputFieldEl) { e.preventDefault(); const start = inputFieldEl.selectionStart; inputFieldEl.value = inputFieldEl.value.substring(0, start) + ' ' + inputFieldEl.value.substring(start); inputFieldEl.selectionStart = inputFieldEl.selectionEnd = start + 1; inputFieldEl.dispatchEvent(new Event('input', { bubbles: true })); playKeySound('space'); return; }
        if (document.activeElement === inputFieldEl) { let keyType = 'normal'; if (e.key === 'Backspace') keyType = 'backspace'; else if (e.key === ' ' || e.code === 'Space') keyType = 'space'; else if (e.key === 'Enter') keyType = 'enter'; else if (e.key.length === 1) keyType = 'letter'; if (keyType !== 'normal' || (e.key.length === 1 && !e.ctrlKey && !e.altKey)) {
            let wrong = false;
            if (keyType === 'letter') {
                const pos = inputFieldEl.value.length;
                wrong = !!state.text && pos < state.text.length && inputFieldEl.value[pos] !== state.text[pos];
            }
            if (wrong) playErrorSound(); else playKeySound(keyType);
        } }
        const keyElement = document.querySelector(`.key[data-key="${e.code}"]`); if (keyElement) keyElement.classList.add('key-pressed');
    }

    function handleKeyUp(e) { const keyElement = document.querySelector(`.key[data-key="${e.code}"]`); if (keyElement) keyElement.classList.remove('key-pressed'); }

    function updateProgressPie(percentage) { if(!progressPieChartEl || !progressPieTextEl) return; const degrees = percentage * 3.6; const correctColor = 'var(--correct-color)'; const inactiveColor = '#3b4048'; progressPieChartEl.style.background = `conic-gradient(${correctColor} ${degrees}deg, ${inactiveColor} ${degrees}deg)`; progressPieTextEl.textContent = `${Math.round(percentage)}%`; }

    function showHint() {
        if (state.isTestRunning && state.input.length < state.text.length) {
            hintUsed = true;
            renderText();
        }
    }
    inputFieldEl.addEventListener('input', handleInput);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('keyup', handleKeyUp);

    // Restart / Try Again: in learn mode, replay the current curriculum step
    // (state.currentLessonIndex is stale there), otherwise replay the mission.
    function retryCurrentLesson() {
        const al = state.activeLesson;
        if (al && al.isTest) {
            const p = lastTestParams || {};
            startTypingTest(p.kind || 'page', p);
            return;
        }
        if (al && al.isLearn) loadLearnStep(al.learnStep);
        else loadLesson(state.currentLessonIndex);
    }
    restartBtn.addEventListener('click', () => {
        const al = state.activeLesson;
        if (al && al.isTest) { retryCurrentLesson(); return; }
        if (al && al.isLearn) { loadLearnStep(al.learnStep); return; }
        loadLesson(restartBtn.textContent === "Start Over" ? 0 : state.currentLessonIndex);
    });
    tryAgainBtn.addEventListener('click', retryCurrentLesson);
    if (tryHardBtn) tryHardBtn.addEventListener('click', () => {
        if (tryHardBtn) tryHardBtn.classList.add('hidden');
        setDifficulty('hard');
        retryCurrentLesson();
    });
    nextLessonBtn.addEventListener('click', () => {
        const al = state.activeLesson;
        if (al && al.isLearn) {
            // Last curriculum step: the button says "Back to Home"
            if (al.learnStep >= CURRICULUM.length - 1) {
            }
            learnNext();
        } else {
            showMissionBriefing(state.currentLessonIndex + 1);
        }
    });

    // Mission briefing "Let's Go!" button
    document.getElementById('mission-start-btn').addEventListener('click', () => {
        document.getElementById('mission-modal').classList.add('hidden');
        loadLesson(pendingMissionIndex);
        buddySay(pick(BUDDY_LINES.go), 2500);
    });

    // Poke the buddies: Roary answers out loud in his deep lion voice.
    function buddyCelebratePulse() {
        const panel = document.getElementById('buddy-panel');
        panel.classList.remove('celebrating');
        panel.classList.add('celebrating');
        clearTimeout(panel._celT);
        panel._celT = setTimeout(() => panel.classList.remove('celebrating'), 1500);
    }
    document.getElementById('buddy-panel').addEventListener('click', () => {
        const line = pick(BUDDY_LINES.tickle);
        buddySay(line, 2200);
        roarSpeak(line);
        buddyCelebratePulse();
    });
    // Bo the warthog talks too — click him directly for his wobbly voice.
    const buddyHog = document.getElementById('buddy-hog');
    if (buddyHog) buddyHog.addEventListener('click', (e) => {
        e.stopPropagation();
        const line = pick(BUDDY_LINES.tickle.concat(BUDDY_LINES.bo));
        buddySay(line, 2200);
        boSpeak(line);
        buddyCelebratePulse();
    });

    // Idle chatter: Roary & Bo keep talking to each other while you type.
    const BUDDY_CHAT = [
        ["Roary: Bo, your typing form is improving.", "Bo: And Roary, your roars are getting cozier."],
        ["Bo: Do you think the cheetah can type 100 WPM?", "Roary: No. But I can ROAR 100 times!"],
        ["Roary: Take your time, typist.", "Bo: I'm relaxed. Thinking about snacks."],
        ["Bo: My snout smells victory!", "Roary: That's mud, Bo."],
        ["Roary: One more mission, then a lion nap.", "Bo: A lion nap sounds perfect."]
    ];
    let buddyChatIdx = Math.floor(Math.random() * BUDDY_CHAT.length);
    let lastBuddyChat = Date.now();
    setInterval(() => {
        if (!buddyVoiceOn) return;
        if (document.hidden) return;
        if (Date.now() - lastBuddyChat < 45000) return; // don't interrupt recent activity
        const bubble = document.getElementById('buddy-speech');
        if (bubble && !bubble.classList.contains('hidden')) return; // someone's already talking
        lastBuddyChat = Date.now();
        const [l1, l2] = BUDDY_CHAT[buddyChatIdx % BUDDY_CHAT.length];
        buddyChatIdx++;
        buddySay(l1, 2600);
        roarSpeak(l1);
        setTimeout(() => { buddySay(l2, 2600); boSpeak(l2); }, 3200);
    }, 10000);

    // Click Tom's orb → he greets (bubble + voice). He never speaks unprompted.
    const tomOrb = document.getElementById('gemma-orb');
    if (tomOrb) tomOrb.addEventListener('click', () => {
        tomSpeakGreeting();
    });

    // --- v2 wiring ---
    coachBtn.addEventListener('click', askCoach);
    coachCloseBtn.addEventListener('click', () => { coachModal.classList.add('hidden'); inputFieldEl.focus(); });
    challengeBtn.addEventListener('click', startChallenge);
    dailyBtn.addEventListener('click', startDaily);
    authLoginBtn.addEventListener('click', submitAuth);
    authRegisterBtn.addEventListener('click', () => showAuthModal('register'));
    authGuestBtn.addEventListener('click', continueAsGuest);
    userBadge.addEventListener('click', () => {
        if (currentUserId()) { if (confirm('Log out and switch user?')) logout(); }
        else showAuthModal('login');
    });

    // ===== Theme picker: change background any time =====
    const THEMES = {
        dark:   { '--bg-color': '#31363f', '--text-color': '#dcdfe4', '--main-color': '#61afef', '--error-color': '#e06c75', '--correct-color': '#98c379', '--panel-color': '#21252b', '--panel-hover-color': '#3b4048' , label: 'Midnight', emoji: '🌙' },
        light:  { '--bg-color': '#f5f2ea', '--text-color': '#2f3437', '--main-color': '#2f81c7', '--error-color': '#d0505a', '--correct-color': '#4e9a3c', '--panel-color': '#ffffff', '--panel-hover-color': '#d9d4c8' , label: 'Daylight', emoji: '☀️' },
        ocean:  { '--bg-color': '#0e2a3d', '--text-color': '#cfe6f2', '--main-color': '#4fc3f7', '--error-color': '#ef6e7a', '--correct-color': '#6fd08c', '--panel-color': '#081c2b', '--panel-hover-color': '#1a4258' , label: 'Ocean', emoji: '🌊' },
        forest: { '--bg-color': '#1f3325', '--text-color': '#d7e8d0', '--main-color': '#8bc98a', '--error-color': '#e07a6a', '--correct-color': '#b5d968', '--panel-color': '#15251a', '--panel-hover-color': '#2e4a36' , label: 'Jungle', emoji: '🌴' },
        sunset: { '--bg-color': '#3d1f33', '--text-color': '#f3dbe8', '--main-color': '#f2a65a', '--error-color': '#ff6b81', '--correct-color': '#ffd166', '--panel-color': '#2b1524', '--panel-hover-color': '#57304a' , label: 'Sunset', emoji: '🌅' },
        paper:  { '--bg-color': '#e8e0cf', '--text-color': '#3a3226', '--main-color': '#a8622f', '--error-color': '#b3402f', '--correct-color': '#5c7a3d', '--panel-color': '#f7f2e6', '--panel-hover-color': '#cfc5ae' , label: 'Paper', emoji: '📜' },
        rainbow: { '--bg-color': '#ff5959', '--bg-image': 'linear-gradient(120deg, #ff5959, #ffbd69, #fffa86, #77dd77, #66c0ff, #ba9dff, #f7a8ff, #ff5959)', '--bg-size': '400% 400%', '--bg-anim': 'rainbow-bg 12s ease infinite', '--text-color': '#ffffff', '--main-color': '#ffffff', '--error-color': '#ff2e4d', '--correct-color': '#7CFC00', '--panel-color': 'rgba(0, 0, 0, 0.45)', '--panel-hover-color': 'rgba(255, 255, 255, 0.25)', label: 'Rainbow', emoji: '🌈' }
    };
    function applyTheme(name) {
        const t = (THEMES[name] && THEMES[name]) || THEMES.dark;
        for (const [k, v] of Object.entries(t)) {
            if (!k.startsWith('--')) continue;
            if (k === '--bg-photo' || k === '--bg-photo-size') continue; // set separately below
            document.documentElement.style.setProperty(k, v);
        }
        // Rainbow theme: animated gradient background (or clear it for others).
        if (t['--bg-image']) {
            document.documentElement.style.setProperty('--bg-image', t['--bg-image']);
            document.documentElement.style.setProperty('--bg-size', t['--bg-size'] || '400% 400%');
            document.documentElement.style.setProperty('--bg-anim', t['--bg-anim'] || '');
        } else {
            document.documentElement.style.removeProperty('--bg-image');
            document.documentElement.style.removeProperty('--bg-size');
            document.documentElement.style.removeProperty('--bg-anim');
        }
        // Photo background: applied via a layered background-image on body.
        const photo = t['--bg-photo'];
        if (photo) {
            document.documentElement.style.setProperty('--bg-photo', `url("${photo}")`);
            document.documentElement.style.setProperty('--bg-photo-size', t['--bg-photo-size'] || 'cover');
            document.documentElement.style.setProperty('--photo-scrim', 'rgba(0, 0, 0, 0.35)');
        } else {
            document.documentElement.style.removeProperty('--bg-photo');
            document.documentElement.style.removeProperty('--bg-photo-size');
            document.documentElement.style.removeProperty('--photo-scrim');
        }
        currentThemeName = name;
        document.querySelectorAll('.theme-swatch').forEach(s => s.classList.toggle('active', s.dataset.theme === name));
        // Only persist color themes; photo themes are restored separately via
        // typing.theme.photo so a removed photo never leaves a dangling name.
        if (!t['--bg-photo']) {
            try { localStorage.setItem('typing.theme', name); } catch (e) {}
        }
    }
    function renderThemeSwatches() {
        const box = document.getElementById('theme-swatches');
        if (!box) return;
        let html = '';
        for (const [id, t] of Object.entries(THEMES)) {
            const label = t.label || id;
            const emoji = t.emoji ? t.emoji + ' ' : '';
            html += `<button class="theme-swatch" data-theme="${id}" title="${emoji}${label}" aria-label="${label} theme"></button>`;
        }
        box.innerHTML = html;
        box.querySelectorAll('.theme-swatch').forEach(sw => {
            sw.addEventListener('click', () => applyTheme(sw.dataset.theme));
        });
        box.querySelectorAll('.theme-swatch').forEach(s => s.classList.toggle('active', s.dataset.theme === currentThemeName));
    }
    let currentThemeName = 'dark';
    function loadFileThemes() {
        // Themes added as files in static/themes/ (live — no server restart).
        return fetch(API_BASE + '/api/themes').then(r => r.ok ? r.json() : { themes: {} }).then(data => {
            for (const [name, t] of Object.entries(data.themes || {})) {
                if (!t.colors || !Object.keys(t.colors).length) continue;
                THEMES[name] = Object.assign({}, t.colors, { label: t.label, emoji: t.emoji });
            }
        }).catch(() => {});
    }
    let savedTheme = 'dark';
    try { savedTheme = localStorage.getItem('typing.theme') || 'dark'; } catch (e) {}
    currentThemeName = savedTheme;
    applyTheme(savedTheme);
    loadFileThemes().then(() => {
        renderThemeSwatches();
        // Re-apply so file themes added since last visit stick.
        try {
            const st = localStorage.getItem('typing.theme');
            if (st && THEMES[st] && st !== 'dark') applyTheme(st);
        } catch (e) {}
        // Photo themes win over the plain color theme (restored last).
        restorePhotoTheme();
    });
    document.getElementById('theme-btn').addEventListener('click', () => {
        document.getElementById('theme-modal').classList.remove('hidden');
    });
    document.getElementById('theme-close-btn').addEventListener('click', () => {
        document.getElementById('theme-modal').classList.add('hidden');
    });
    document.getElementById('theme-reset-btn').addEventListener('click', () => {
        applyTheme('dark');
        showToast('Theme reset to Midnight 🌙', 'success');
    });
    document.getElementById('theme-modal').addEventListener('click', (e) => {
        if (e.target.id === 'theme-modal') document.getElementById('theme-modal').classList.add('hidden');
    });
    // Upload a theme file straight from the picker.
    const themeUploadInput = document.getElementById('theme-upload');
    const themeUploadStatus = document.getElementById('theme-upload-status');
    if (themeUploadInput && themeUploadStatus) {
        themeUploadInput.addEventListener('change', async () => {
            const file = themeUploadInput.files && themeUploadInput.files[0];
            if (!file) return;
            themeUploadStatus.textContent = 'Uploading…';
            try {
                const fd = new FormData();
                fd.append('file', file);
                const res = await fetch(API_BASE + '/api/themes/upload', { method: 'POST', body: fd });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.detail || ('HTTP ' + res.status));
                themeUploadStatus.textContent = '✅ Added! Refreshing themes…';
                await loadFileThemes();
                renderThemeSwatches();
                applyTheme(data.name);
            } catch (err) {
                themeUploadStatus.textContent = '❌ ' + (err.message || 'Upload failed');
            } finally {
                themeUploadInput.value = '';
            }
        });
    }
    document.querySelectorAll('.theme-swatch').forEach(sw => {
        sw.addEventListener('click', () => applyTheme(sw.dataset.theme));
    });

    // ---- Photo backgrounds: upload an image, use it as the page background ----
    const photoInput = document.getElementById('theme-photo-upload');
    const photoStatus = document.getElementById('theme-photo-status');
    const photoClear = document.getElementById('theme-photo-clear');

    function photoThemeName() {
        try { return localStorage.getItem('typing.theme.photo') || ''; } catch (e) { return ''; }
    }
    function setPhotoTheme(name, url) {
        // Register (or update) a theme that layers the photo over the current palette.
        const base = THEMES[currentThemeName] || THEMES.dark;
        const colors = {};
        for (const [k, v] of Object.entries(base)) {
            if (k.startsWith('--')) colors[k] = v;
        }
        const photoTheme = Object.assign({}, colors, {
            '--bg-photo': url,
            label: 'Photo: ' + name,
            emoji: '📷',
        });
        THEMES[name] = photoTheme;
        try {
            localStorage.setItem('typing.theme.photo', name);
            localStorage.setItem('typing.theme.photo.url', url);
        } catch (e) {}
        renderThemeSwatches();
        applyTheme(name);
        if (photoClear) photoClear.classList.remove('hidden');
    }
    function clearPhotoTheme() {
        const cur = photoThemeName();
        try {
            localStorage.removeItem('typing.theme.photo');
            localStorage.removeItem('typing.theme.photo.url');
        } catch (e) {}
        if (cur && THEMES[cur] && THEMES[cur]['--bg-photo']) delete THEMES[cur]['--bg-photo'];
        applyTheme(cur && THEMES[cur] && !THEMES[cur]['--bg-photo'] ? cur : 'dark');
        renderThemeSwatches();
        if (photoClear) photoClear.classList.add('hidden');
        if (photoStatus) photoStatus.textContent = '';
    }
    if (photoInput && photoStatus) {
        photoInput.addEventListener('change', async () => {
            const file = photoInput.files && photoInput.files[0];
            if (!file) return;
            photoStatus.textContent = 'Uploading photo…';
            try {
                const fd = new FormData();
                fd.append('file', file);
                const res = await fetch(API_BASE + '/api/themes/photo', { method: 'POST', body: fd });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.detail || ('HTTP ' + res.status));
                const name = 'photo-' + Date.now();
                setPhotoTheme(name, data.url);
                photoStatus.textContent = '✅ Photo applied!';
            } catch (err) {
                photoStatus.textContent = '❌ ' + (err.message || 'Upload failed');
            } finally {
                photoInput.value = '';
            }
        });
    }
    if (photoClear) photoClear.addEventListener('click', clearPhotoTheme);
    // Restore a previously chosen photo theme on load. The THEMES table is
    // rebuilt from scratch each page load, so re-register the photo theme
    // from the saved name + the photo URL stored alongside it. Must run AFTER
    // loadFileThemes() completes, or the late applyTheme() would wipe it.
    function restorePhotoTheme() {
        const name = photoThemeName();
        if (!name) return;
        let url = '';
        try { url = localStorage.getItem('typing.theme.photo.url') || ''; } catch (e) {}
        if (!url) { clearPhotoTheme(); return; }
        const base = THEMES.dark;
        const colors = {};
        for (const [k, v] of Object.entries(base)) if (k.startsWith('--')) colors[k] = v;
        THEMES[name] = Object.assign({}, colors, { '--bg-photo': url, label: 'Photo', emoji: '📷' });
        renderThemeSwatches();
        applyTheme(name);
        if (photoClear) photoClear.classList.remove('hidden');
    }

    // Badges modal + sound toggle
    document.getElementById('badges-btn').addEventListener('click', () => { renderBadges(); badgesModal.classList.remove('hidden'); });
    document.getElementById('badges-close-btn').addEventListener('click', () => badgesModal.classList.add('hidden'));
    document.getElementById('sound-btn').addEventListener('click', () => {
        buddyVoiceOn = !buddyVoiceOn;
        try { localStorage.setItem('typing.voice', buddyVoiceOn ? 'on' : 'off'); } catch (e) {}
        if (!buddyVoiceOn && 'speechSynthesis' in window) window.speechSynthesis.cancel();
        updateSoundBtn();
        buddySay(buddyVoiceOn ? 'Voice on! 🔊' : 'Voice off! 🔇', 1600);
    });

    // Jungle Trail map
    document.getElementById('map-btn').addEventListener('click', () => { renderMap(); document.getElementById('map-modal').classList.remove('hidden'); });
    document.getElementById('map-close-btn').addEventListener('click', () => document.getElementById('map-modal').classList.add('hidden'));

    // Learn mode (step-by-step per-key curriculum)
    document.getElementById('learn-btn').addEventListener('click', () => enterLearn(learnStartStep()));
    document.getElementById('learn-prev-btn').addEventListener('click', learnPrev);
    document.getElementById('learn-next-btn').addEventListener('click', learnNext);
    document.getElementById('learn-exit-btn').addEventListener('click', exitLearn);

    // Difficulty picker
    document.querySelectorAll('.diff-opt').forEach(b => b.addEventListener('click', () => setDifficulty(b.dataset.diff)));
    updateDifficultyUI();

    // History drawer toggle
    function setHistoryOpen(open) {
        if (!historyDrawer) return;
        historyDrawer.classList.toggle('closed', !open);
    }
    if (historyTab) historyTab.addEventListener('click', () => setHistoryOpen(historyDrawer.classList.contains('closed')));
    if (historyClose) historyClose.addEventListener('click', () => setHistoryOpen(false));
    if (window.innerWidth >= 1400) setHistoryOpen(true);

    const initAudioOnce = () => { initAudioContext(); document.removeEventListener('click', initAudioOnce); document.removeEventListener('keydown', initAudioOnce); };
    document.addEventListener('click', initAudioOnce);
    document.addEventListener('keydown', initAudioOnce);
    loadKeySounds(); // preload samples early (context may start suspended; decode still works)

    updateClock = () => { const now = new Date(); const secondDegrees = now.getSeconds() * 6; const minuteDegrees = now.getMinutes() * 6 + now.getSeconds() * 0.1; const hourDegrees = (now.getHours() % 12) * 30 + now.getMinutes() * 0.5; if(hourHand && minuteHand && secondHand) { secondHand.style.transform = `translateX(-50%) rotate(${secondDegrees}deg)`; minuteHand.style.transform = `translateX(-50%) rotate(${minuteDegrees}deg)`; hourHand.style.transform = `translateX(-50%) rotate(${hourDegrees}deg)`; } };
    updateClock(); setInterval(updateClock, 1000);

    // Lesson-first progression (TypingMaster style): the app opens directly on
    // the step-by-step curriculum, resuming at the first step not yet mastered —
    // no need to find and press a "Learn" button. Missions become the default
    // only after every curriculum step has been passed (Exit Learn also jumps there).
    (function startDefaultMode() {
        if (gameConfig.startLessonIndex) { loadLesson(gameConfig.startLessonIndex); return; }
        const doneSteps = learnCompleted();
        const nextStep = CURRICULUM.findIndex((_, i) => !doneSteps.includes(i));
        if (nextStep === -1) loadLesson(0);   // curriculum mastered → missions
        else enterLearn(nextStep);
    })();
    updateUserBadge();
    updateSoundBtn();

    // ---- Feature wiring: hints, custom text, pit mode, pet ----
    document.getElementById('hint-btn').addEventListener('click', showHint);
    document.addEventListener('keydown', (e) => {
        if (e.key.toLowerCase() === 'h' && document.activeElement === inputFieldEl && !e.ctrlKey && !e.altKey && !e.metaKey) showHint();
    });

    const customModal = document.getElementById('custom-modal');
    document.getElementById('custom-btn').addEventListener('click', () => customModal.classList.remove('hidden'));
    document.getElementById('custom-cancel-btn').addEventListener('click', () => customModal.classList.add('hidden'));
    document.getElementById('custom-start-btn').addEventListener('click', () => {
        const raw = document.getElementById('custom-text-input').value.replace(/\s+/g, ' ').trim().slice(0, 600);
        if (raw.length < 10) { showToast('Type at least 10 characters first!', 'error'); return; }
        customModal.classList.add('hidden');
        learnState.active = false;
        loadLesson(state.currentLessonIndex); // reset title chrome
        const words = raw.split(' ').length;
        startLesson({
            title: '✏️ Custom Mission', quest: '', text: raw,
            targetWpm: Math.max(10, Math.min(80, Math.round(words / 1.5))),
            targetAcc: 92, isChallenge: true, isCustom: true,
        });
        document.getElementById('custom-text-input').value = '';
    });

    const pitModal = document.getElementById('pit-modal');
    document.getElementById('pit-btn').addEventListener('click', () => pitModal.classList.remove('hidden'));
    document.getElementById('pit-cancel-btn').addEventListener('click', () => pitModal.classList.add('hidden'));
    document.getElementById('pit-start-btn').addEventListener('click', () => {
        pitModal.classList.add('hidden');
        learnState.active = false;
        pitStart();
    });

    document.getElementById('pet-widget').addEventListener('click', () => {
        petRender(false);
        const stage = PET_STAGES[petStageFor(petGet('typing.pet.xp', 0))];
        gemmaSpeak(`${stage.name} says hi!`, { duration: 2500 });
    });
    petRender(false);

    // Session restore: a saved token keeps the user logged in across reloads.
    (async () => {
        let guestFlag = false;
        try { guestFlag = localStorage.getItem('typing.guest') === '1'; } catch (e) {}
        if (authToken()) {
            try { await api('/api/me'); } catch (e) { /* offline blip or expired; loadProgress handles 401 */ }
        } else if (!guestFlag) {
            showAuthModal('login');
        }
        loadProgress();
    })();
    // Live daily-goal clock: counts minutes spent typing today (session-based).
    let dailyGoalSeconds = 0;
    let dailyGoalTimer = null;
    function updateDailyGoal() {
        const el = document.getElementById('dg-time');
        if (!el) return;
        const m = Math.floor(dailyGoalSeconds / 60);
        const s = dailyGoalSeconds % 60;
        el.textContent = String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
    }
    function tickDailyGoal() {
        if (state.isTestRunning) {
            dailyGoalSeconds++;
            updateDailyGoal();
        }
    }
    if (!dailyGoalTimer) dailyGoalTimer = setInterval(tickDailyGoal, 1000);


    // ============================================================
    // ---- MINI-GAMES: Word Catcher & Word Rain ------------------
    // ============================================================
    const MINI_GAME_WORDS = [
        'cat','dog','sun','run','red','big','hat','cup','box','fox',
        'jump','fast','star','tree','frog','drum','ship','moon','bird','kite',
        'apple','house','water','happy','tiger','piano','mouse','juice','bread','cloud',
        'purple','rocket','garden','monkey','basket','orange','school','friend','little','banana',
        'typing','jungle','castle','rainbow','elephant','computer','keyboard','adventure'
    ];
    const miniGame = { active: null, score: 0, best: 0, raf: null };

    function miniGameSaveBest(kind, score) {
        try {
            const key = 'typing.minigame.best.' + kind;
            const best = parseInt(localStorage.getItem(key) || '0', 10);
            if (score > best) { localStorage.setItem(key, String(score)); miniGame.best = score; }
        } catch (e) {}
    }
    function miniGameBest(kind) {
        try { return parseInt(localStorage.getItem('typing.minigame.best.' + kind) || '0', 10); } catch (e) { return 0; }
    }

    function openMiniGame(kind) {
        let overlay = document.getElementById('minigame-overlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'minigame-overlay';
            overlay.innerHTML = `
                <div id="minigame-hud">
                    <span id="minigame-title"></span>
                    <span id="minigame-score"></span>
                    <button id="minigame-exit" title="Back to games"><i class="fas fa-xmark"></i></button>
                </div>
                <canvas id="minigame-canvas" width="900" height="520"></canvas>
                <input id="minigame-input" autocomplete="off" spellcheck="false" />
            `;
            document.body.appendChild(overlay);
            document.getElementById('minigame-exit').addEventListener('click', closeMiniGame);
            const inp = document.getElementById('minigame-input');
            inp.addEventListener('input', () => {
                const v = inp.value.trim().toLowerCase();
                if (!v) return;
                if (miniGame.tryWord && miniGame.tryWord(v)) inp.value = '';
            });
        }
        overlay.classList.remove('hidden');
        inputFieldEl.blur();
        if (kind === 'catcher') startCatcher();
        else if (kind === 'ninja') startNinja();
        else if (kind === 'balloons') startBalloons();
        else if (kind === 'ztype') startZType();
        else startWordRain();
        setTimeout(() => { const inp = document.getElementById('minigame-input'); if (inp) inp.focus(); }, 60);
    }

    function closeMiniGame() {
        const overlay = document.getElementById('minigame-overlay');
        if (overlay) overlay.classList.add('hidden');
        if (miniGame.raf) cancelAnimationFrame(miniGame.raf);
        miniGame.raf = null;
        miniGame.active = null;
    }

    function miniCanvas() { return document.getElementById('minigame-canvas'); }

    // ---------- Word Catcher: type the word on the falling block ----------
    function startCatcher() {
        const canvas = miniCanvas();
        const ctx = canvas.getContext('2d');
        const W = canvas.width, H = canvas.height;
        miniGame.active = 'catcher';
        miniGame.score = 0;
        let lives = 3, level = 1, words = [];
        let catcherX = W / 2, lastTime = performance.now(), spawnTimer = 0;
        let alive = true;

        function spawnWord() {
            const pool = MINI_GAME_WORDS.filter(w => w.length <= 4 + level);
            const w = pool[Math.floor(Math.random() * pool.length)];
            words.push({ text: w, x: 60 + Math.random() * (W - 120), y: -30, speed: 40 + level * 14 + Math.random() * 20 });
        }

        miniGame.tryWord = (typed) => {
            // Target the lowest uncaught word matching what was typed.
            let best = null;
            for (const wd of words) {
                if (wd.text.startsWith(typed) && (!best || wd.y > best.y)) best = wd;
            }
            if (best) {
                if (best.text === typed) {
                    words = words.filter(w => w !== best);
                    miniGame.score++;
                    if (miniGame.score % 8 === 0) level++;
                    playKeySound('normal');
                }
                return true;
            }
            return false;
        };

        function draw(dt) {
            ctx.clearRect(0, 0, W, H);
            // sky gradient
            const g = ctx.createLinearGradient(0, 0, 0, H);
            g.addColorStop(0, '#1a2a4a'); g.addColorStop(1, '#2d4a2d');
            ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
            // ground
            ctx.fillStyle = '#3a5a2a'; ctx.fillRect(0, H - 20, W, 20);
            // catcher (basket)
            ctx.fillStyle = '#c8842a';
            ctx.fillRect(catcherX - 45, H - 60, 90, 40);
            ctx.fillStyle = '#a8641a';
            ctx.fillRect(catcherX - 45, H - 60, 90, 8);
            // words on blocks
            ctx.textAlign = 'center';
            for (const wd of words) {
                const bw = wd.text.length * 14 + 18;
                ctx.fillStyle = 'rgba(255,255,255,0.92)';
                ctx.fillRect(wd.x - bw / 2, wd.y - 18, bw, 30);
                ctx.fillStyle = '#222';
                ctx.font = 'bold 20px monospace';
                ctx.fillText(wd.text, wd.x, wd.y + 4);
            }
            // HUD
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 18px sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText('Score: ' + miniGame.score + '   Lives: ' + '❤'.repeat(lives) + '   Level: ' + level, 14, 28);
        }

        function loop(now) {
            if (miniGame.active !== 'catcher') return;
            const dt = Math.min(0.05, (now - lastTime) / 1000);
            lastTime = now;
            spawnTimer -= dt;
            if (spawnTimer <= 0 && alive) { spawnWord(); spawnTimer = Math.max(0.7, 2.2 - level * 0.15); }
            // move words
            for (const wd of words) wd.y += wd.speed * dt;
            // catcher follows the input (moves toward last typed char region: simple — center on mouse)
            // miss detection
            const missed = words.filter(wd => wd.y > H - 30);
            if (missed.length) {
                words = words.filter(wd => wd.y <= H - 30);
                lives -= missed.length;
                playErrorSound();
                if (lives <= 0) { alive = false; endCatcher(); }
            }
            draw(dt);
            if (alive && miniGame.active === 'catcher') miniGame.raf = requestAnimationFrame(loop);
        }

        function endCatcher() {
            miniGameSaveBest('catcher', miniGame.score);
            ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0, 0, W, H);
            ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
            ctx.font = 'bold 42px sans-serif';
            ctx.fillText('GAME OVER', W / 2, H / 2 - 30);
            ctx.font = '24px sans-serif';
            ctx.fillText('Score: ' + miniGame.score + '  |  Best: ' + miniGameBest('catcher'), W / 2, H / 2 + 10);
            ctx.fillText('Click Exit to play again', W / 2, H / 2 + 50);
            document.getElementById('minigame-title').textContent = '🍎 Word Catcher';
        }

        // catcher moves with mouse
        canvas.onmousemove = (e) => {
            const r = canvas.getBoundingClientRect();
            catcherX = (e.clientX - r.left) * (W / r.width);
        };
        document.getElementById('minigame-title').textContent = '🍎 Word Catcher — type the word on the falling block!';
        spawnTimer = 0.5;
        miniGame.raf = requestAnimationFrame(loop);
    }

    // ---------- Word Rain: type as many words as you can in 45s ----------
    function startWordRain() {
        const canvas = miniCanvas();
        const ctx = canvas.getContext('2d');
        const W = canvas.width, H = canvas.height;
        miniGame.active = 'rain';
        miniGame.score = 0;
        let timeLeft = 45;
        let words = [];
        let spawnTimer = 0;
        let lastTime = performance.now();
        let finished = false;

        function spawnWord() {
            const w = MINI_GAME_WORDS[Math.floor(Math.random() * MINI_GAME_WORDS.length)];
            words.push({ text: w, x: 80 + Math.random() * (W - 160), y: -20, speed: 35 + Math.random() * 30 });
        }

        miniGame.tryWord = (typed) => {
            // find lowest word matching
            let best = null;
            for (const wd of words) if (wd.text.startsWith(typed) && (!best || wd.y > best.y)) best = wd;
            if (best && best.text === typed) {
                words = words.filter(w => w !== best);
                miniGame.score++;
                playKeySound('normal');
                return true;
            }
            return false;
        };

        function loop(now) {
            if (miniGame.active !== 'rain') return;
            const dt = Math.min(0.05, (now - lastTime) / 1000);
            lastTime = now;
            if (!finished) {
                timeLeft -= dt;
                if (timeLeft <= 0) { timeLeft = 0; finished = true; endRain(); }
                spawnTimer -= dt;
                if (spawnTimer <= 0) { spawnWord(); spawnTimer = 1.1 + Math.random() * 0.8; }
                for (const wd of words) wd.y += wd.speed * dt;
                words = words.filter(wd => wd.y < H + 30);
            }
            // draw
            ctx.clearRect(0, 0, W, H);
            const g = ctx.createLinearGradient(0, 0, 0, H);
            g.addColorStop(0, '#0d1b3d'); g.addColorStop(1, '#1b3a5a');
            ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
            ctx.textAlign = 'center';
            for (const wd of words) {
                const bw = wd.text.length * 13 + 16;
                ctx.fillStyle = 'rgba(140,200,255,0.15)';
                ctx.fillRect(wd.x - bw / 2, wd.y - 17, bw, 28);
                ctx.fillStyle = '#cfe8ff';
                ctx.font = 'bold 19px monospace';
                ctx.fillText(wd.text, wd.x, wd.y + 3);
            }
            ctx.fillStyle = '#ffd54a';
            ctx.font = 'bold 22px sans-serif';
            ctx.textAlign = 'left';
            ctx.fillText('⏱ ' + Math.ceil(timeLeft) + 's', 14, 30);
            ctx.textAlign = 'right';
            ctx.fillText('Score: ' + miniGame.score, W - 14, 30);
            if (!finished) miniGame.raf = requestAnimationFrame(loop);
        }

        function endRain() {
            miniGameSaveBest('rain', miniGame.score);
            ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0, 0, W, H);
            ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
            ctx.font = 'bold 42px sans-serif';
            ctx.fillText("TIME'S UP!", W / 2, H / 2 - 30);
            ctx.font = '24px sans-serif';
            ctx.fillText('Words typed: ' + miniGame.score + '  |  Best: ' + miniGameBest('rain'), W / 2, H / 2 + 10);
            document.getElementById('minigame-title').textContent = '🌧 Word Rain';
        }

        document.getElementById('minigame-title').textContent = '🌧 Word Rain — type the words before they fall!';
        spawnTimer = 0.3;
        miniGame.raf = requestAnimationFrame(loop);
    }
    // ==================== ARCADE: Ninja / Balloons / ZType ====================
    const ARCADE_WORDS = ['the','cat','sun','run','jump','apple','happy','tiger','rocket','jungle','castle','rainbow','typing','monkey','banana','friend','purple','garden','orange','piano','cloud','mouse','juice','bread','star','moon','tree','frog','ship','bird','kite','drum','water','house','music','light','dream','magic','power','space','comet','planet','ninja','blaze','storm','shadow','thunder','crystal','dragon','knight','forest','meadow','river','island','summer','winter','spring','autumn','breeze','candle','castle','velvet','silver','golden','whisper','lantern','harvest','pumpkin','feather','diamond','journey','mystery','freedom','harmony','melody','rhythm','victory','zebra','walrus','otter','lemur','bison','falcon','badger','gopher'];

    // ---------- Keyboard Ninja: slice falling fruit-words ----------
    function startNinja() {
        const canvas = miniCanvas();
        const ctx = canvas.getContext('2d');
        const W = canvas.width, H = canvas.height;
        miniGame.active = 'ninja';
        miniGame.score = 0;
        let lives = 3, level = 1;
        let fruits = [], slashes = [], pops = [];
        let spawnAcc = 0, last = performance.now(), running = true;

        function spawnFruit() {
            const word = ARCADE_WORDS[(Math.random() * Math.min(ARCADE_WORDS.length, 12 + level * 6)) | 0];
            const speed = (H * 0.045 + level * 6) / 60 * (0.8 + Math.random() * 0.5);
            fruits.push({ word, x: 60 + Math.random() * (W - 120), y: -30, speed, r: Math.max(30, word.length * 7 + 18) });
        }

        miniGame.tryWord = (typed) => {
            let best = -1, bestD = 1e9;
            fruits.forEach((f, i) => {
                if (f.word === typed) { const d = Math.hypot(f.x - W / 2, f.y - H); if (d < bestD) { bestD = d; best = i; } }
            });
            if (best < 0) return false;
            const f = fruits[best];
            slashes.push({ x1: 20 + Math.random() * 60, y1: H - 40, x2: f.x + 40, y2: f.y - 30, life: 0.25 });
            pops.push({ x: f.x, y: f.y, life: 0.5, word: f.word });
            fruits.splice(best, 1);
            miniGame.score++;
            if (miniGame.score % 8 === 0) level++;
            return true;
        };

        function loop(now) {
            const dt = Math.min(0.05, (now - last) / 1000); last = now;
            spawnAcc += dt;
            const spawnEvery = Math.max(0.55, 1.9 - level * 0.12);
            if (spawnAcc > spawnEvery) { spawnAcc = 0; spawnFruit(); }
            ctx.clearRect(0, 0, W, H);
            const g = ctx.createLinearGradient(0, 0, 0, H);
            g.addColorStop(0, '#2b1b0e'); g.addColorStop(1, '#4a2f15');
            ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
            ctx.fillStyle = 'rgba(0,0,0,0.25)';
            for (let i = 0; i < 7; i++) ctx.fillRect(i * (W / 7), 0, 3, H);
            fruits.forEach(f => { f.y += f.speed * 60 * dt; });
            fruits = fruits.filter(f => {
                if (f.y > H - 46) { lives--; return false; }
                return true;
            });
            fruits.forEach(f => {
                ctx.beginPath();
                ctx.fillStyle = '#8bc34a';
                ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
                ctx.beginPath();
                ctx.fillStyle = '#a5d867';
                ctx.arc(f.x - f.r * 0.25, f.y - f.r * 0.25, f.r * 0.55, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = '#1b3a08';
                ctx.font = 'bold ' + Math.min(22, f.r * 0.5) + 'px sans-serif';
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText(f.word, f.x, f.y);
            });
            slashes.forEach(s => {
                s.life -= dt;
                if (s.life > 0) {
                    ctx.strokeStyle = 'rgba(255,255,255,' + (s.life * 4) + ')';
                    ctx.lineWidth = 4; ctx.beginPath();
                    ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
                }
            });
            slashes = slashes.filter(s => s.life > 0);
            pops.forEach(p => {
                p.life -= dt;
                if (p.life > 0) {
                    ctx.fillStyle = 'rgba(255,215,64,' + (p.life * 2) + ')';
                    ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'center';
                    ctx.fillText('+1', p.x, p.y - (0.5 - p.life) * 40);
                }
            });
            pops = pops.filter(p => p.life > 0);
            ctx.fillStyle = '#ffd54a'; ctx.font = 'bold 20px sans-serif';
            ctx.textAlign = 'left'; ctx.textBaseline = 'top';
            ctx.fillText('Score: ' + miniGame.score + '   Level: ' + level, 14, 14);
            ctx.textAlign = 'right';
            ctx.fillText('❤'.repeat(Math.max(0, lives)) || '—', W - 14, 14);
            if (lives <= 0) {
                running = false;
                miniGameSaveBest('ninja', miniGame.score);
                ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0, 0, W, H);
                ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.font = 'bold 42px sans-serif'; ctx.fillText('SLICED OUT!', W / 2, H / 2 - 30);
                ctx.font = '22px sans-serif';
                ctx.fillText('Fruit sliced: ' + miniGame.score + '  |  Best: ' + miniGameBest('ninja'), W / 2, H / 2 + 12);
                return;
            }
            if (running) miniGame.raf = requestAnimationFrame(loop);
        }
        document.getElementById('minigame-title').textContent = '🥷 Keyboard Ninja — slice the words before they hit the ground!';
        miniGame.raf = requestAnimationFrame(loop);
    }

    // ---------- Type-a-Balloon: pop balloons before they float away ----------
    function startBalloons() {
        const canvas = miniCanvas();
        const ctx = canvas.getContext('2d');
        const W = canvas.width, H = canvas.height;
        miniGame.active = 'balloons';
        miniGame.score = 0;
        let lives = 3;
        const COLORS = ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa', '#d81b60'];
        let balloons = [], pops = [];
        let spawnAcc = 0, last = performance.now(), level = 1;

        function spawnBalloon() {
            balloons.push({
                word: ARCADE_WORDS[(Math.random() * Math.min(ARCADE_WORDS.length, 10 + level * 5)) | 0],
                x: 70 + Math.random() * (W - 140),
                y: H + 60,
                speed: (0.55 + level * 0.06) * (0.8 + Math.random() * 0.4) * 60,
                sway: Math.random() * Math.PI * 2,
                color: COLORS[(Math.random() * COLORS.length) | 0],
            });
        }

        miniGame.tryWord = (typed) => {
            let best = -1, bestD = 1e9;
            balloons.forEach((b, i) => {
                if (b.word === typed) { const d = b.y; if (d < bestD) { bestD = d; best = i; } }
            });
            if (best < 0) return false;
            const b = balloons[best];
            pops.push({ x: b.x, y: b.y, life: 0.4, color: b.color });
            balloons.splice(best, 1);
            miniGame.score++;
            if (miniGame.score % 10 === 0) level++;
            return true;
        };

        function loop(now) {
            const dt = Math.min(0.05, (now - last) / 1000); last = now;
            spawnAcc += dt;
            const every = Math.max(0.6, 2.0 - level * 0.1);
            if (spawnAcc > every) { spawnAcc = 0; spawnBalloon(); if (level > 3 && Math.random() < 0.35) spawnBalloon(); }
            const sky = ctx.createLinearGradient(0, 0, 0, H);
            sky.addColorStop(0, '#81d4fa'); sky.addColorStop(1, '#e1f5fe');
            ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
            ctx.fillStyle = 'rgba(255,255,255,0.85)';
            [[120, 70, 34], [420, 46, 26], [700, 90, 30], [260, 130, 22]].forEach(c => {
                ctx.beginPath(); ctx.arc(c[0], c[1], c[2], 0, Math.PI * 2); ctx.arc(c[0] + c[2], c[1] + 6, c[2] * 0.75, 0, Math.PI * 2); ctx.fill();
            });
            balloons.forEach(b => { b.y -= b.speed * dt; b.sway += dt * 2; });
            balloons = balloons.filter(b => {
                if (b.y < -50) { lives--; return false; }
                return true;
            });
            balloons.forEach(b => {
                const x = b.x + Math.sin(b.sway) * 12, r = 34;
                ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1.5;
                ctx.beginPath(); ctx.moveTo(x, b.y + r); ctx.quadraticCurveTo(x + 6, b.y + r + 18, x, b.y + r + 34); ctx.stroke();
                ctx.beginPath(); ctx.fillStyle = b.color;
                ctx.ellipse(x, b.y, r * 0.85, r, 0, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = 'rgba(255,255,255,0.35)';
                ctx.beginPath(); ctx.ellipse(x - r * 0.3, b.y - r * 0.35, r * 0.22, r * 0.3, -0.5, 0, Math.PI * 2); ctx.fill();
                ctx.fillStyle = '#fff'; ctx.font = 'bold 15px sans-serif';
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 3;
                ctx.strokeText(b.word, x, b.y);
                ctx.fillText(b.word, x, b.y);
            });
            pops.forEach(p => {
                p.life -= dt;
                if (p.life > 0) {
                    ctx.strokeStyle = p.color; ctx.lineWidth = 3;
                    const rr = (0.4 - p.life) * 160;
                    for (let a = 0; a < 6; a++) {
                        ctx.beginPath();
                        ctx.moveTo(p.x + Math.cos(a) * rr * 0.4, p.y + Math.sin(a) * rr * 0.4);
                        ctx.lineTo(p.x + Math.cos(a) * rr, p.y + Math.sin(a) * rr);
                        ctx.stroke();
                    }
                }
            });
            pops = pops.filter(p => p.life > 0);
            ctx.fillStyle = '#0d47a1'; ctx.font = 'bold 20px sans-serif';
            ctx.textAlign = 'left'; ctx.textBaseline = 'top';
            ctx.fillText('Popped: ' + miniGame.score + '   Level: ' + level, 14, 14);
            ctx.textAlign = 'right';
            ctx.fillText('❤'.repeat(Math.max(0, lives)) || '—', W - 14, 14);
            if (lives <= 0) {
                miniGameSaveBest('balloons', miniGame.score);
                ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0, 0, W, H);
                ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.font = 'bold 42px sans-serif'; ctx.fillText('BALLOONS AWAY!', W / 2, H / 2 - 30);
                ctx.font = '22px sans-serif';
                ctx.fillText('Popped: ' + miniGame.score + '  |  Best: ' + miniGameBest('balloons'), W / 2, H / 2 + 12);
                return;
            }
            miniGame.raf = requestAnimationFrame(loop);
        }
        document.getElementById('minigame-title').textContent = '🎈 Type-a-Balloon — pop them before they float away!';
        miniGame.raf = requestAnimationFrame(loop);
    }

    // ---------- ZType: space shooter, type enemy words to fire ----------
    function startZType() {
        const canvas = miniCanvas();
        const ctx = canvas.getContext('2d');
        const W = canvas.width, H = canvas.height;
        miniGame.active = 'ztype';
        miniGame.score = 0;
        let lives = 3, level = 1;
        let enemies = [], bullets = [], stars = [];
        let spawnAcc = 0, last = performance.now();
        const SHIP_Y = H - 46;
        for (let i = 0; i < 90; i++) stars.push({ x: Math.random() * W, y: Math.random() * H, s: Math.random() * 1.8 + 0.4 });

        miniGame.tryWord = (typed) => {
            let best = -1, bestD = 1e9;
            enemies.forEach((e, i) => {
                if (e.word === typed) { const d = e.y; if (d < bestD) { bestD = d; best = i; } }
            });
            if (best < 0) return false;
            const e = enemies[best];
            bullets.push({ x: W / 2, y: SHIP_Y - 14, target: e });
            return true;
        };

        function loop(now) {
            const dt = Math.min(0.05, (now - last) / 1000); last = now;
            spawnAcc += dt;
            const every = Math.max(0.8, 2.6 - level * 0.15);
            if (spawnAcc > every) {
                spawnAcc = 0;
                const pool = ARCADE_WORDS.slice(0, 20 + level * 8);
                enemies.push({
                    word: pool[(Math.random() * pool.length) | 0],
                    x: 80 + Math.random() * (W - 160), y: -20,
                    speed: 22 + level * 5 + Math.random() * 12,
                });
            }
            ctx.fillStyle = '#05070f'; ctx.fillRect(0, 0, W, H);
            stars.forEach(s => {
                s.y += s.s * 30 * dt;
                if (s.y > H) { s.y = 0; s.x = Math.random() * W; }
                ctx.fillStyle = 'rgba(255,255,255,' + (0.3 + s.s * 0.3) + ')';
                ctx.fillRect(s.x, s.y, s.s, s.s);
            });
            enemies.forEach(e => { e.y += e.speed * dt; });
            enemies = enemies.filter(e => {
                if (e.y > SHIP_Y - 30) { lives--; return false; }
                return true;
            });
            enemies.forEach(e => {
                ctx.fillStyle = '#ef5350';
                ctx.beginPath();
                ctx.moveTo(e.x, e.y + 14); ctx.lineTo(e.x - 16, e.y - 8);
                ctx.lineTo(e.x - 6, e.y - 4); ctx.lineTo(e.x, e.y - 14);
                ctx.lineTo(e.x + 6, e.y - 4); ctx.lineTo(e.x + 16, e.y - 8);
                ctx.closePath(); ctx.fill();
                ctx.fillStyle = '#fff'; ctx.font = 'bold 16px monospace';
                ctx.textAlign = 'center'; ctx.textBaseline = 'top';
                ctx.fillText(e.word, e.x, e.y + 18);
            });
            bullets = bullets.filter(b => {
                if (!enemies.includes(b.target)) return false;
                const dx = b.target.x - b.x, dy = b.target.y - b.y;
                const d = Math.hypot(dx, dy);
                const step = 520 * dt;
                if (d <= step) {
                    enemies.splice(enemies.indexOf(b.target), 1);
                    miniGame.score++;
                    if (miniGame.score % 8 === 0) level++;
                    return false;
                }
                b.x += dx / d * step; b.y += dy / d * step;
                ctx.fillStyle = '#ffd54a';
                ctx.beginPath(); ctx.arc(b.x, b.y, 3.5, 0, Math.PI * 2); ctx.fill();
                return true;
            });
            ctx.fillStyle = '#4fc3f7';
            ctx.beginPath();
            ctx.moveTo(W / 2, SHIP_Y - 16); ctx.lineTo(W / 2 - 18, SHIP_Y + 8);
            ctx.lineTo(W / 2 - 6, SHIP_Y + 4); ctx.lineTo(W / 2 - 6, SHIP_Y + 12);
            ctx.lineTo(W / 2 + 6, SHIP_Y + 12); ctx.lineTo(W / 2 + 6, SHIP_Y + 4);
            ctx.lineTo(W / 2 + 18, SHIP_Y + 8);
            ctx.closePath(); ctx.fill();
            ctx.fillStyle = '#ffd54a'; ctx.font = 'bold 20px sans-serif';
            ctx.textAlign = 'left'; ctx.textBaseline = 'top';
            ctx.fillText('Score: ' + miniGame.score + '   Wave: ' + level, 14, 14);
            ctx.textAlign = 'right';
            ctx.fillText('❤'.repeat(Math.max(0, lives)) || '—', W - 14, 14);
            if (lives <= 0) {
                miniGameSaveBest('ztype', miniGame.score);
                ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0, 0, W, H);
                ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.font = 'bold 42px sans-serif'; ctx.fillText('FLEET DOWN!', W / 2, H / 2 - 30);
                ctx.font = '22px sans-serif';
                ctx.fillText('Ships down: ' + miniGame.score + '  |  Best: ' + miniGameBest('ztype'), W / 2, H / 2 + 12);
                return;
            }
            miniGame.raf = requestAnimationFrame(loop);
        }
        document.getElementById('minigame-title').textContent = '🚀 Z-Type — type enemy words to blast them!';
        miniGame.raf = requestAnimationFrame(loop);
    }

    // Nav tabs (cosmetic except Games/Themes which do something real).
    document.querySelectorAll('.home-nav button').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.home-nav button').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            const tab = btn.dataset.tab;
            const gamesBox = document.getElementById('home-games');
            const progBox = document.getElementById('home-progress-page');
            const themesBox = document.getElementById('home-themes-page');
            const petsBox = document.getElementById('home-pets-page');
            const testsBox = document.getElementById('home-tests-page');
            const shopBox = document.getElementById('home-shop-page');
            const panelBox = document.querySelector('.home-panel');
            if (tab === 'progress' && progBox) {
                // Show the dedicated progress page.
                gamesBox.classList.add('home-hidden');
                if (petsBox) petsBox.classList.add('home-hidden');
                if (themesBox) themesBox.classList.add('home-hidden');
                if (panelBox) panelBox.classList.add('home-hidden');
                renderProgressPage();
                progBox.classList.remove('home-hidden');
                return;
            }
            if (tab === 'themes' && themesBox) {
                // Show the dedicated themes page.
                gamesBox.classList.add('home-hidden');
                if (progBox) progBox.classList.add('home-hidden');
                if (petsBox) petsBox.classList.add('home-hidden');
                if (panelBox) panelBox.classList.add('home-hidden');
                renderThemesPage();
                themesBox.classList.remove('home-hidden');
                return;
            }
            if (tab === 'pets' && petsBox) {
                // Show the dedicated pets page.
                gamesBox.classList.add('home-hidden');
                if (progBox) progBox.classList.add('home-hidden');
                if (themesBox) themesBox.classList.add('home-hidden');
                if (panelBox) panelBox.classList.add('home-hidden');
                renderPetsPage();
                petsBox.classList.remove('home-hidden');
                return;
            }
            if (tab === 'tests' && testsBox) {
                // Show the dedicated tests page.
                gamesBox.classList.add('home-hidden');
                if (progBox) progBox.classList.add('home-hidden');
                if (themesBox) themesBox.classList.add('home-hidden');
                if (petsBox) petsBox.classList.add('home-hidden');
                if (panelBox) panelBox.classList.add('home-hidden');
                renderTestsPage();
                testsBox.classList.remove('home-hidden');
                return;
            }
            if (tab === 'shop' && shopBox) {
                gamesBox.classList.add('home-hidden');
                if (progBox) progBox.classList.add('home-hidden');
                if (petsBox) petsBox.classList.add('home-hidden');
                if (themesBox) themesBox.classList.add('home-hidden');
                if (panelBox) panelBox.classList.add('home-hidden');
                renderShopPage();
                shopBox.classList.remove('home-hidden');
                return;
            }
            if (progBox) progBox.classList.add('home-hidden');
            if (themesBox) themesBox.classList.add('home-hidden');
            if (petsBox) petsBox.classList.add('home-hidden');
            if (testsBox) testsBox.classList.add('home-hidden');
            if (shopBox) shopBox.classList.add('home-hidden');
            if (panelBox) panelBox.classList.remove('home-hidden');
            if (tab === 'games') {
                renderGamesGrid();
            }
            if (tab === 'games') gamesBox.classList.remove('home-hidden');
        });
    });

    // ---------- Progress tab: full on-page progress view ----------
    function renderProgressPage() {
        const box = document.getElementById('home-progress-page');
        if (!box) return;
        const p = homeStats();
        const learned = (() => { try { return JSON.parse(localStorage.getItem('typing.learn') || '[]'); } catch (e) { return []; } })();
        const per = p.per_lesson || {};
        const xp = homeTotalXp();
        const lvl = treeLevelFor(xp);
        const passedMissions = lessons.map((L, i) => !!(per[String(i)] && per[String(i)].passed));
        const gamesBest = (() => { try { return JSON.parse(localStorage.getItem('typing.games.best') || '{}'); } catch (e) { return {}; } })();
        const esc = t => String(t).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
        const total = passedMissions.filter(Boolean).length + learned.length;
        const overallPct = Math.min(100, Math.round(total / (lessons.length + CURRICULUM.length) * 100));

        const missionRows = lessons.map((L, i) => {
            const e = per[String(i)] || {};
            return `<tr class="${e.passed ? 'ok' : ''}">
                <td>${i + 1}</td><td class="ttl">${esc(L.title.replace(/^Mission \d+: /, ''))}</td>
                <td>${L.targetWpm} / ${L.targetAcc}%</td>
                <td>${e.best_wpm || '—'}</td><td>${e.best_accuracy ? e.best_accuracy + '%' : '—'}</td>
                <td>${e.attempts || 0}</td>
                <td>${e.passed ? '<span class="rp-pass">✓ Passed</span>' : '<span class="rp-fail">Not yet</span>'}</td></tr>`;
        }).join('');

        const learnRows = CURRICULUM.map((c, i) => {
            const done = learned.includes(i);
            return `<tr class="${done ? 'ok' : ''}"><td>Step ${i + 1}</td><td class="ttl">${esc(c.title || c.name || ('Step ' + (i + 1)))}</td>
                <td>${done ? '<span class="rp-pass">✓ Done</span>' : '<span class="rp-fail">Pending</span>'}</td></tr>`;
        }).join('');

        const gameRows = Object.entries(gamesBest).map(([k, v]) =>
            `<tr><td class="ttl">${esc(k)}</td><td>${v}</td></tr>`).join('') ||
            '<tr><td class="ttl" colspan="2">No game scores yet</td></tr>';

        box.innerHTML = `
        <div class="prog-hero">
            <div class="prog-hero-left">
                <div class="prog-avatar">🌳</div>
                <div>
                    <div class="prog-title">My Progress</div>
                    <div class="prog-sub">Level ${lvl + 1} — ${esc(TREE_LEVELS[lvl])} · ${xp} XP</div>
                </div>
            </div>
            <div class="prog-hero-right">
                <button class="prog-btn" id="prog-report-btn"><i class="fas fa-chart-pie"></i> Full Report</button>
                <button class="prog-btn" id="prog-print-btn"><i class="fas fa-print"></i> Print</button>
            </div>
        </div>
        <div class="prog-cards">
            <div class="prog-card"><div class="prog-num">${overallPct}%</div><div class="prog-label">Course complete</div></div>
            <div class="prog-card"><div class="prog-num">${passedMissions.filter(Boolean).length}/${lessons.length}</div><div class="prog-label">Missions passed</div></div>
            <div class="prog-card"><div class="prog-num">${learned.length}/${CURRICULUM.length}</div><div class="prog-label">Learn steps</div></div>
            <div class="prog-card"><div class="prog-num">${p.best_wpm || 0}</div><div class="prog-label">Best WPM</div></div>
            <div class="prog-card"><div class="prog-num">${p.best_accuracy || 100}%</div><div class="prog-label">Best accuracy</div></div>
            <div class="prog-card"><div class="prog-num">${p.streak_days || 0}</div><div class="prog-label">Day streak</div></div>
            <div class="prog-card"><div class="prog-num">${formatDuration(p.total_practice_seconds || 0)}</div><div class="prog-label">Practice time</div></div>
            <div class="prog-card"><div class="prog-num">${xp}</div><div class="prog-label">Total XP</div></div>
        </div>
        <div class="prog-bigbar"><div class="prog-bigfill" style="width:${overallPct}%"></div><div class="prog-bigtxt">${overallPct}% of the whole course</div></div>
        <h3 class="prog-h">🎯 Missions</h3>
        <table class="rp-table"><thead><tr><th>#</th><th>Mission</th><th>Target</th><th>Best WPM</th><th>Best Acc</th><th>Attempts</th><th>Status</th></tr></thead>
        <tbody>${missionRows}</table>
        <h3 class="prog-h">🎓 Learn to Type steps</h3>
        <table class="rp-table"><thead><tr><th>Step</th><th>Title</th><th>Status</th></tr></thead>
        <tbody>${learnRows}</tbody></table>
        <h3 class="prog-h">🎮 Best game scores</h3>
        <table class="rp-table"><thead><tr><th>Game</th><th>Best</th></tr></thead>
        <tbody>${gameRows}</tbody></table>`;

        const rep = document.getElementById('prog-report-btn');
        if (rep) rep.addEventListener('click', openProgressReport);
        const prn = document.getElementById('prog-print-btn');
        if (prn) prn.addEventListener('click', openProgressReport);
    }

    // ---------- Themes tab: full on-page theme picker ----------
    // ---------- Pets tab: typing.com-style pet collection ----------
    // Each pet unlocks at a lifetime XP threshold and is equipped/unequipped.
    const PETS = [
        { rar: 'legendary', emoji: '🦖', name: 'Chomper',   min: 100 },
        { rar: 'legendary', emoji: '🦊', name: 'Dash',      min: 150 },
        { rar: 'legendary', emoji: '🦄', name: 'Nova',      min: 200 },
        { rar: 'legendary', emoji: '🐲', name: 'Ember',     min: 250 },
        { rar: 'legendary', emoji: '🤖', name: 'Bolt',      min: 300 },
        { rar: 'legendary', emoji: '🐺', name: 'Shadow',    min: 350 },
        { rar: 'rare', emoji: '🐶', name: 'Biscuit',   min: 25 },
        { rar: 'rare', emoji: '🐱', name: 'Momo',      min: 35 },
        { rar: 'rare', emoji: '🐧', name: 'Waddles',   min: 50 },
        { rar: 'rare', emoji: '🦉', name: 'Professor', min: 60 },
        { rar: 'rare', emoji: '🐢', name: 'Sheldon',   min: 70 },
        { rar: 'rare', emoji: '🦊', name: 'Finn',      min: 80 },
        { rar: 'common', emoji: '🐹', name: 'Peanut',  min: 0 },
        { rar: 'common', emoji: '🐰', name: 'Clover',  min: 5 },
        { rar: 'common', emoji: '🐸', name: 'Hoppy',   min: 10 },
        { rar: 'common', emoji: '🐤', name: 'Pip',     min: 15 },
    ];
    const PETS_RAR_LABEL = { legendary: 'LEGENDARY', rare: 'RARE', common: 'COMMON' };
    const PETS_RAR_ORDER = ['legendary', 'rare', 'common'];

    function petsUnlocked() {
        try { return JSON.parse(localStorage.getItem('typing.pets.unlocked') || '[]'); } catch (e) { return []; }
    }
    function petsSaveUnlocked(list) { try { localStorage.setItem('typing.pets.unlocked', JSON.stringify(list)); } catch (e) {} }
    function petsEquipped() { try { return localStorage.getItem('typing.pets.equipped') || ''; } catch (e) { return ''; } }
    function petsCheckNew() {
        // Auto-unlock any pets whose XP threshold the lifetime XP now covers.
        const xp = homeTotalXp();
        const unlocked = petsUnlocked();
        let changed = false;
        PETS.forEach(p => {
            if (xp >= p.min && unlocked.indexOf(p.name) === -1) { unlocked.push(p.name); changed = true; }
        });
        if (changed) {
            petsSaveUnlocked(unlocked);
            if (!petsEquipped()) {
                // Equip the first newly unlocked pet by default.
                const first = PETS.find(p => unlocked.indexOf(p.name) !== -1);
                if (first) petsEquip(first.name);
            }
        }
        return unlocked;
    }
    function petsEquip(name) {
        try { localStorage.setItem('typing.pets.equipped', name); } catch (e) {}
        renderPetsPage();
        renderPetCompanion();
        if (typeof gemmaSpeak === 'function' && name) gemmaSpeak(`${name} is ready to cheer you on!`);
    }
    function renderPetCompanion() {
        // Show the equipped pet next to the daily goal, like typing.com does.
        let el = document.getElementById('home-pet-companion');
        const equipped = petsEquipped();
        const pet = PETS.find(p => p.name === equipped);
        if (!pet) { if (el) el.remove(); return; }
        if (!el) {
            el = document.createElement('div');
            el.id = 'home-pet-companion';
            el.title = 'Your typing pet';
            const goal = document.querySelector('.home-dailygoal');
            if (goal && goal.parentNode) goal.parentNode.insertBefore(el, goal.nextSibling);
            else return;
        }
        el.innerHTML = `<div class="hpc-emoji">${pet.emoji}</div><div class="hpc-name">${pet.name}</div>`;
    }
    function renderPetsPage() {
        const box = document.getElementById('home-pets-page');
        if (!box) return;
        const esc = t => String(t).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
        const xp = homeTotalXp();
        const unlocked = petsCheckNew();
        const equipped = petsEquipped();

        const sections = PETS_RAR_ORDER.map(rar => {
            const pets = PETS.filter(p => p.rar === rar);
            const cards = pets.map(p => {
                const has = unlocked.indexOf(p.name) !== -1;
                const isEq = equipped === p.name;
                const emojiHtml = has ? p.emoji : `<span class="pp-silhouette">?</span>`;
                return `<div class="pp-card${isEq ? ' equipped' : ''}${has ? '' : ' locked'}" data-pet="${esc(p.name)}">
                    ${isEq ? '<div class="pp-eq-badge">EQUIPPED</div>' : ''}
                    <div class="pp-emoji">${emojiHtml}</div>
                    <div class="pp-name">${has ? esc(p.name) : '???'}</div>
                    ${has ? '' : `<div class="pp-lock"><i class="fas fa-lock"></i> ${p.min} XP</div>`}
                </div>`;
            }).join('');
            return `<div class="pp-section">
                <span class="pp-rarity pp-rar-${rar}">${PETS_RAR_LABEL[rar]}</span>
                <div class="pp-row">${cards}</div>
            </div>`;
        }).join('');

        const got = PETS.filter(p => unlocked.indexOf(p.name) !== -1).length;
        const coins = coinsGet();
        const eggCards = EGGS.map(e => `
            <div class="pe-card" data-egg="${e.id}">
                <div class="pe-emoji">${e.emoji}</div>
                <div class="pe-name">${esc(e.name)}</div>
                <div class="pe-blurb">${esc(e.blurb)}</div>
                <div class="pe-cost"><i class="fas fa-coins"></i> ${e.cost}</div>
                <button class="pe-buy" ${coins < e.cost ? 'disabled' : ''}>${coins < e.cost ? 'Need ' + (e.cost - coins) + ' more' : 'Hatch!'}</button>
            </div>`).join('');
        box.innerHTML = `
        <div class="prog-hero">
            <div class="prog-hero-left">
                <div class="prog-avatar">🐾</div>
                <div>
                    <div class="prog-title">Pets</div>
                    <div class="prog-sub">Keep typing to earn coins and hatch eggs — ${got}/${PETS.length} collected · <i class="fas fa-coins" style="color:#f5b942"></i> ${coins} coins</div>
                </div>
            </div>
            <div class="prog-hero-right">
                <button class="prog-btn" id="pp-unequip-btn"><i class="fas fa-times"></i> Unequip</button>
            </div>
        </div>
        <div class="pp-section">
            <span class="pp-rarity pp-rar-eggs">🥚 EGG SHOP</span>
            <div class="pe-row">${eggCards}</div>
        </div>
        ${sections}`;

        box.querySelectorAll('.pe-card .pe-buy:not([disabled])').forEach(btn => {
            btn.addEventListener('click', () => startHatch(btn.closest('.pe-card').dataset.egg));
        });

        box.querySelectorAll('.pp-card:not(.locked)').forEach(card => {
            card.addEventListener('click', () => {
                const name = card.dataset.pet;
                if (petsEquipped() === name) {
                    try { localStorage.setItem('typing.pets.equipped', ''); } catch (e) {}
                } else {
                    petsEquip(name);
                }
            });
        });
        const ub = document.getElementById('pp-unequip-btn');
        if (ub) ub.addEventListener('click', () => {
            try { localStorage.setItem('typing.pets.equipped', ''); } catch (e) {}
            renderPetsPage();
            renderPetCompanion();
        });
    }

    // ---- Egg hatching overlay ----
    function startHatch(eggId) {
        const egg = EGGS.find(e => e.id === eggId);
        if (!egg) return;
        if (coinsGet() < egg.cost) { showToast(`Need ${egg.cost - coinsGet()} more coins!`, 'error'); return; }
        let overlay = document.getElementById('hatch-overlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'hatch-overlay';
            document.body.appendChild(overlay);
        }
        overlay.innerHTML = `
            <div class="hatch-box">
                <div class="hatch-egg" id="hatch-egg">${egg.emoji}</div>
                <div class="hatch-msg" id="hatch-msg">Hatching your ${egg.name}...</div>
                <div class="hatch-result" id="hatch-result"></div>
                <button class="hatch-done hidden" id="hatch-done">Awesome!</button>
            </div>`;
        overlay.classList.remove('hidden');
        const eggEl = document.getElementById('hatch-egg');
        const msg = document.getElementById('hatch-msg');
        const result = document.getElementById('hatch-result');
        const done = document.getElementById('hatch-done');
        // wobble for a moment, then reveal
        eggEl.classList.add('wobble');
        playBadgeSound();
        setTimeout(() => {
            const res = eggsHatch(egg.id);
            eggEl.classList.remove('wobble');
            if (res.type === 'pet') {
                eggEl.textContent = res.pet.emoji;
                msg.textContent = `You hatched ${res.pet.name}!`;
                result.innerHTML = `<span class="pp-rarity pp-rar-${res.pet.rar}">${PETS_RAR_LABEL[res.pet.rar]}</span>`;
                renderPetsPage();
                renderPetCompanion();
                confettiBurst(80);
                playSuccessSound();
                if (typeof gemmaSpeak === 'function') gemmaSpeak(`Wow! You hatched ${res.pet.name}!`, { duration: 3000 });
            } else {
                eggEl.textContent = '✨';
                msg.textContent = `Every pet of that rarity is already yours!`;
                result.innerHTML = `<span class="hatch-refund">+${res.refund} coins refund</span>`;
                coinsBadgeRender();
                renderPetsPage();
            }
            done.classList.remove('hidden');
            done.onclick = () => { overlay.classList.add('hidden'); };
        }, 1400);
        overlay.onclick = (ev) => { if (ev.target === overlay && !done.classList.contains('hidden')) overlay.classList.add('hidden'); };
    }

    // ============ SHOP: spend coins on premium themes, eggs & boosts ============
    // Premium items that cost coins. Keyed by item id.
    const SHOP_ITEMS = {
        // Themes (must exist in THEMES under the same id)
        'theme-neon':   { kind: 'theme', themeId: 'neon',   emoji: '🌆', name: 'Neon Nights Theme', cost: 150, blurb: 'Electric pink & purple city glow' },
        'theme-rainbow':{ kind: 'theme', themeId: 'rainbow',emoji: '🌈', name: 'Rainbow Theme',     cost: 200, blurb: 'Animated rainbow gradient background' },
        'theme-paper':  { kind: 'theme', themeId: 'paper',  emoji: '📜', name: 'Paper Theme',       cost: 100, blurb: 'Warm notebook & parchment look' },
        'theme-sunset': { kind: 'theme', themeId: 'sunset', emoji: '🌅', name: 'Sunset Theme',      cost: 120, blurb: 'Cozy dusk pinks & golds' },
        // Consumables
        'egg-rare':     { kind: 'egg', eggId: 'rare',   emoji: '🥚', name: 'Rare Egg',   cost: 80,  blurb: 'Great odds of a rare pet' },
        'egg-golden':   { kind: 'egg', eggId: 'golden', emoji: '✨', name: 'Golden Egg', cost: 200, blurb: 'A guaranteed legendary pet!' },
        'boost-x2':     { kind: 'boost', boostId: 'x2', emoji: '⚡', name: '2x Coins Boost', cost: 150, blurb: 'Double coins for your next 3 lessons' },
    };
    // Games for sale — buy once with coins, unlocked forever.
    // `free: true` games are always playable without buying.
    const GAMES_FOR_SALE = {
        'ninja':    { emoji: '🥷', name: 'Keyboard Ninja',  blurb: 'Slice the words before they hit the ground!', cost: 80 },
        'balloons': { emoji: '🎈', name: 'Type-a-Balloon', blurb: 'Pop the balloons by typing their words.', cost: 60 },
        'ztype':    { emoji: '🚀', name: 'Z-Type',         blurb: 'Type enemy words to blast them out of the sky.', cost: 120 },
        'catcher':  { emoji: '🍎', name: 'Word Catcher',   blurb: 'Catch the falling fruit with typed words.', cost: 60 },
        'rain':     { emoji: '🌧️', name: 'Word Rain',       blurb: 'Type the words before the rain lands.', cost: 100 },
        'pit':      { emoji: '🌋', name: 'Pit Run',        blurb: 'Help Bo the warthog dodge the pits!', cost: 150 },
        'race':     { emoji: '🐆', name: 'Cheetah Race',   blurb: 'Outrun the cheetah by typing fast.', cost: 150, free: true },
        'daily':    { emoji: '🌟', name: 'Daily Challenge', blurb: 'One shot per day — big coin rewards!', cost: 0, free: true },
        'custom':   { emoji: '✏️', name: 'Type Your Own',  blurb: 'Practice any text you paste in.', cost: 0, free: true },
    };
    function gameOwned(id) {
        const g = GAMES_FOR_SALE[id];
        if (!g || g.free) return true;
        return shopOwn('game:' + id);
    }
    function launchGame(id) {
        if (!gameOwned(id)) { shopGamePrompt(id); return; }
        if (id === 'ninja' || id === 'balloons' || id === 'ztype' || id === 'catcher' || id === 'rain') { openMiniGame(id); return; }
        if (id === 'pit') { document.getElementById('pit-modal').classList.remove('hidden'); return; }
        if (id === 'custom') { document.getElementById('custom-modal').classList.remove('hidden'); return; }
        if (id === 'daily') { document.getElementById('daily-btn').click(); return; }
        if (id === 'race') { loadLesson(0); return; }
    }
    // Confirmation popup for buying a locked game.
    function shopGamePrompt(id) {
        const g = GAMES_FOR_SALE[id];
        if (!g) return;
        let m = document.getElementById('game-buy-modal');
        if (!m) {
            m = document.createElement('div');
            m.id = 'game-buy-modal';
            m.className = 'modal-overlay hidden';
            m.innerHTML = '<div class="modal-content">' +
                '<div id="gb-emoji" style="font-size:2.6rem"></div>' +
                '<h2 id="gb-title" style="margin:.4rem 0 .2rem"></h2>' +
                '<p class="modal-hint" id="gb-blurb" style="margin-bottom:.6rem"></p>' +
                '<div id="gb-price" style="font-size:1.25rem;font-weight:700;color:#f5b942;margin-bottom:1rem"></div>' +
                '<div class="modal-buttons">' +
                '<button id="gb-buy"><i class="fas fa-coins"></i> Buy</button>' +
                '<button id="gb-cancel" class="secondary">Not now</button>' +
                '</div></div>';
            document.body.appendChild(m);
            m.querySelector('#gb-cancel').addEventListener('click', () => m.classList.add('hidden'));
            m.addEventListener('click', e => { if (e.target === m) m.classList.add('hidden'); });
        }
        m.querySelector('#gb-emoji').textContent = g.emoji;
        m.querySelector('#gb-title').textContent = g.name;
        m.querySelector('#gb-blurb').textContent = g.blurb;
        const coins = coinsGet();
        const can = coins >= g.cost;
        m.querySelector('#gb-price').innerHTML = can
            ? `<i class="fas fa-coins"></i> ${g.cost} coins`
            : `<i class="fas fa-coins"></i> ${g.cost} coins — you need ${g.cost - coins} more, keep typing!`;
        const buyBtn = m.querySelector('#gb-buy');
        buyBtn.disabled = !can;
        buyBtn.style.opacity = can ? '1' : '0.5';
        buyBtn.style.cursor = can ? 'pointer' : 'not-allowed';
        buyBtn.onclick = () => {
            if (coinsGet() < g.cost) return;
            coinsSet(coinsGet() - g.cost);
            shopAddOwned('game:' + id);
            coinsBadgeRender();
            m.classList.add('hidden');
            showToast(`🎉 You bought ${g.name}!`, 'success');
            playSuccessSound && playSuccessSound();
            try { renderShopPage(); } catch (e) {}
            renderGamesGrid();
            launchGame(id);
        };
        m.classList.remove('hidden');
    }
    // Build the arcade grid on the Games tab (re-renderable after purchases).
    function renderGamesGrid() {
        const gamesBox = document.getElementById('home-games');
        if (!gamesBox) return;
        const banner = {
            ninja: '🥷🍎', balloons: '🎈☁️', ztype: '🚀👾', catcher: '🍎🧺',
            rain: '🌧⌨️', pit: '🌋🐗', race: '🐆💨', daily: '🌟🏆', custom: '✏️📜',
        };
        const sub = {
            ninja: 'Slice the words!', balloons: 'Pop before they float away', ztype: 'Defend the galaxy',
            catcher: 'Catch the falling fruit', rain: 'Type before words land', pit: "Don't fall in!",
            race: 'Outrun the cheetah', daily: 'One shot per day', custom: 'Practice any text',
        };
        gamesBox.innerHTML = `<div class="arcade-grid">` + Object.keys(GAMES_FOR_SALE).map(id => {
            const g = GAMES_FOR_SALE[id];
            const owned = gameOwned(id);
            return `<div class="arcade-card${owned ? '' : ' locked-game'}" data-game="${id}">
                <div class="ac-banner">
                    <div class="ac-emoji">${g.emoji}${owned ? '' : ' 🔒'}</div>
                    <div class="ac-title">${g.name}</div>
                </div>
                <div class="ac-body">
                    <div class="ac-name">${g.name}</div>
                    <div class="ac-sub">${sub[id] || g.blurb}</div>
                    ${owned ? '' : `<div class="ac-price"><i class="fas fa-coins"></i> ${g.cost}</div>`}
                </div>
            </div>`;
        }).join('') + `</div>`;
        gamesBox.querySelectorAll('.arcade-card').forEach(gc => {
            gc.addEventListener('click', () => launchGame(gc.dataset.game));
        });
    }
    // Which premium themes the user has purchased.
    function shopOwned() { try { return JSON.parse(localStorage.getItem('typing.shop.owned') || '[]'); } catch (e) { return []; } }
    function shopOwn(id) { return shopOwned().indexOf(id) !== -1; }
    function shopAddOwned(id) {
        const owned = shopOwned();
        if (owned.indexOf(id) === -1) owned.push(id);
        try { localStorage.setItem('typing.shop.owned', JSON.stringify(owned)); } catch (e) {}
    }
    // A theme is premium if it is in SHOP_ITEMS and not yet owned.
    function themeIsLocked(themeId) {
        const item = Object.values(SHOP_ITEMS).find(i => i.kind === 'theme' && i.themeId === themeId);
        return !!item && !shopOwn(Object.keys(SHOP_ITEMS).find(k => SHOP_ITEMS[k] === item));
    }
    // 2x coin boost: lessons remaining counter in localStorage.
    function boostLessonsLeft() { try { return parseInt(localStorage.getItem('typing.boost.lessons') || '0', 10) || 0; } catch (e) { return 0; } }
    function boostActivate(n) { try { localStorage.setItem('typing.boost.lessons', String(boostLessonsLeft() + n)); } catch (e) {} }
    function boostConsume() { const l = boostLessonsLeft(); if (l > 0) { try { localStorage.setItem('typing.boost.lessons', String(l - 1)); } catch (e) {} } }
    function boostActive() { return boostLessonsLeft() > 0; }

    function renderShopPage() {
        const box = document.getElementById('home-shop-page');
        if (!box) return;
        const coins = coinsGet();
        const esc = t => String(t).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
        const card = (id, item) => {
            const owned = shopOwn(id);
            const affordable = coins >= item.cost;
            const btn = owned
                ? (item.kind === 'theme' ? `<button class="shop-btn owned" data-apply="${item.themeId}">Apply</button>` : `<button class="shop-btn owned" disabled>Owned</button>`)
                : (item.kind === 'boost' && boostActive()
                    ? `<button class="shop-btn active" disabled>Active · ${boostLessonsLeft()} left</button>`
                    : (affordable
                        ? `<button class="shop-btn" data-buy="${id}"><i class="fas fa-coins"></i> ${item.cost} — Buy!</button>`
                        : `<button class="shop-btn cant" data-buy="${id}" title="Keep typing to earn coins">Need ${item.cost - coins} more</button>`));
            return `<div class="shop-card${owned ? ' owned' : ''}">
                <div class="shop-emoji">${item.emoji}</div>
                <div class="shop-name">${item.name}</div>
                <div class="shop-blurb">${item.blurb}</div>
                ${btn}
            </div>`;
        };
        const themes = Object.entries(SHOP_ITEMS).filter(([, i]) => i.kind === 'theme');
        const consumables = Object.entries(SHOP_ITEMS).filter(([, i]) => i.kind !== 'theme');
        const gameCard = ([id, g]) => {
            const owned = gameOwned(id);
            const affordable = coins >= g.cost;
            const btn = owned
                ? `<button class="shop-btn owned" data-play="${id}"><i class="fas fa-play"></i> Play!</button>`
                : (affordable
                    ? `<button class="shop-btn" data-game-buy="${id}"><i class="fas fa-coins"></i> ${g.cost} — Buy!</button>`
                    : `<button class="shop-btn cant" data-game-buy="${id}" title="Keep typing to earn coins">Need ${g.cost - coins} more</button>`);
            return `<div class="shop-card${owned ? ' owned' : ''} game-card">
                <div class="shop-emoji">${g.emoji}</div>
                <div class="shop-name">${g.name}</div>
                <div class="shop-blurb">${g.blurb}</div>
                ${btn}
            </div>`;
        };
        box.innerHTML = `
        <div class="prog-hero">
            <div class="prog-hero-left">
                <div class="prog-avatar">🛒</div>
                <div>
                    <div class="prog-title">Shop</div>
                    <div class="prog-sub">Spend the coins you earn by typing on games, themes, eggs and boosts</div>
                </div>
            </div>
            <div class="prog-hero-right">
                <div class="shop-balance"><i class="fas fa-coins"></i> ${coins} coins</div>
            </div>
        </div>
        <h3 class="shop-h">🎮 Games — buy once, play forever</h3>
        <div class="shop-grid">${Object.entries(GAMES_FOR_SALE).map(([id, g]) => gameCard([id, g])).join('')}</div>
        <h3 class="shop-h">🎨 Premium Themes</h3>
        <div class="shop-grid">${themes.map(([id, i]) => card(id, i)).join('')}</div>
        <h3 class="shop-h">🎁 Boosts & Eggs</h3>
        <div class="shop-grid">${consumables.map(([id, i]) => card(id, i)).join('')}</div>`;

        box.querySelectorAll('[data-buy]').forEach(btn => btn.addEventListener('click', () => shopBuy(btn.dataset.buy)));
        box.querySelectorAll('[data-game-buy]').forEach(btn => btn.addEventListener('click', () => shopGamePrompt(btn.dataset.gameBuy)));
        box.querySelectorAll('[data-play]').forEach(btn => btn.addEventListener('click', () => launchGame(btn.dataset.play)));
        box.querySelectorAll('[data-apply]').forEach(btn => btn.addEventListener('click', () => {
            applyTheme(btn.dataset.apply);
            if (typeof showToast === 'function') showToast('Theme applied!', 'success');
        }));
    }

    function shopBuy(id) {
        const item = SHOP_ITEMS[id];
        if (!item) return;
        if (shopOwn(id) && item.kind === 'theme') { applyTheme(item.themeId); return; }
        const coins = coinsGet();
        if (coins < item.cost) {
            showToast(`Need ${item.cost - coins} more coins — keep typing to earn them!`, 'error');
            return;
        }
        if (item.kind === 'theme') {
            coinsSet(coins - item.cost);
            shopAddOwned(id);
            applyTheme(item.themeId);
            showToast(`Unlocked ${item.emoji} ${item.name}!`, 'success');
        } else if (item.kind === 'egg') {
            coinsSet(coins - item.cost);
            const res = eggsHatch(item.eggId);
            if (res && res.type === 'pet') {
                playSuperStarSound && playSuperStarSound();
                showToast(`🎉 You hatched a ${res.pet.emoji || ''} ${res.pet.name}!`, 'success');
            } else if (res && res.type === 'dupe') {
                showToast(`Hatched a duplicate ${res.rar} pet — refunded ${res.refund} coins.`, 'info');
            }
        } else if (item.kind === 'boost') {
            coinsSet(coins - item.cost);
            boostActivate(3);
            showToast('⚡ 2x coins for your next 3 lessons!', 'success');
        }
        coinsBadgeRender();
        renderShopPage();
    }

    function renderThemesPage() {
        const box = document.getElementById('home-themes-page');
        if (!box) return;
        const esc = t => String(t).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

        const cards = Object.entries(THEMES).map(([id, t]) => {
            const active = id === currentThemeName;
            const hasPhoto = !!t['--bg-photo'];
            const bg = hasPhoto
                ? `background-image:url('${t['--bg-photo']}');background-size:cover;background-position:center;`
                : (t['--bg-image']
                    ? `background:${t['--bg-image']};`
                    : `background:${t['--bg-color']};`);
            const fg = t['--text-color'] || '#fff';
            const preview = `<div class="tp-preview" style="${bg}">
                <span style="color:${t['--main-color'] || fg}">The</span>
                <span style="color:${t['--correct-color'] || fg}">quick</span>
                <span style="color:${t['--error-color'] || fg}">fox</span>
                <span style="color:${fg}">jumps</span>
            </div>`;
            const locked = typeof themeIsLocked === 'function' && themeIsLocked(id);
            return `<div class="tp-card${active ? ' active' : ''}${locked ? ' locked' : ''}" data-theme="${esc(id)}">
                ${preview}
                <div class="tp-name">${t.emoji ? t.emoji + ' ' : ''}${esc(t.label || id)}</div>
                <div class="tp-status">${locked ? '<i class="fas fa-lock"></i> Buy in Shop' : (active ? '✓ In use' : 'Click to apply')}</div>
            </div>`;
        }).join('');

        const hasPhoto = !!(localStorage.getItem('typing.theme.photo.url') || '');
        box.innerHTML = `
        <div class="prog-hero">
            <div class="prog-hero-left">
                <div class="prog-avatar">🎨</div>
                <div>
                    <div class="prog-title">Themes</div>
                    <div class="prog-sub">Pick a look for your typing world — changes apply instantly and are remembered</div>
                </div>
            </div>
            <div class="prog-hero-right">
                <button class="prog-btn" id="tp-reset-btn"><i class="fas fa-undo"></i> Reset to Midnight</button>
            </div>
        </div>
        <div class="tp-grid">${cards}</div>
        <div class="tp-upload-box">
            <h3 class="prog-h">📤 Add your own</h3>
            <p class="tp-upload-hint">Upload a theme file (.json with color codes) or a photo to use as your background. Custom themes are saved and appear above automatically.</p>
            <div class="tp-upload-row">
                <label class="tp-file-btn"><i class="fas fa-upload"></i> Upload theme (.json)
                    <input type="file" id="tp-file-json" accept=".json,application/json" style="display:none">
                </label>
                <label class="tp-file-btn"><i class="fas fa-image"></i> Upload photo background
                    <input type="file" id="tp-file-photo" accept="image/*,.jpg,.jpeg,.png,.gif,.webp" style="display:none">
                </label>
                <button class="prog-btn" id="tp-photo-clear" ${hasPhoto ? '' : 'style="display:none"'}><i class="fas fa-trash"></i> Remove photo background</button>
            </div>
            <div id="tp-upload-status" class="tp-upload-status"></div>
        </div>`;

        // Card clicks -> apply theme.
        box.querySelectorAll('.tp-card').forEach(card => {
            card.addEventListener('click', () => {
                if (card.classList.contains('locked')) {
                    showToast('This theme is locked — buy it in the Shop tab! 🛒', 'error');
                    return;
                }
                applyTheme(card.dataset.theme);
                renderThemesPage();
                if (typeof showToast === 'function') {
                    const t = THEMES[card.dataset.theme];
                    showToast(`Theme: ${(t && (t.emoji || '') + ' ' + (t.label || card.dataset.theme)) || card.dataset.theme} applied!`, 'success');
                }
            });
        });

        // Reset button.
        const reset = document.getElementById('tp-reset-btn');
        if (reset) reset.addEventListener('click', () => {
            applyTheme('dark');
            renderThemesPage();
            if (typeof showToast === 'function') showToast('Theme reset to Midnight 🌙', 'success');
        });

        const status = document.getElementById('tp-upload-status');
        const setStatus = (msg, ok) => { if (status) { status.textContent = msg; status.style.color = ok ? '#7CFC00' : '#ff8080'; } };

        // JSON theme upload.
        const jsonInput = document.getElementById('tp-file-json');
        if (jsonInput) jsonInput.addEventListener('change', async () => {
            const file = jsonInput.files && jsonInput.files[0];
            if (!file) return;
            setStatus('Uploading theme…', true);
            try {
                const fd = new FormData();
                fd.append('file', file);
                const res = await fetch(API_BASE + '/api/themes/upload', { method: 'POST', body: fd });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.detail || ('HTTP ' + res.status));
                await loadFileThemes();
                setStatus('✅ Theme added!', true);
                applyTheme(data.name);
                renderThemesPage();
            } catch (err) {
                setStatus('❌ ' + (err.message || 'Upload failed'), false);
            } finally {
                jsonInput.value = '';
            }
        });

        // Photo background upload.
        const photoInput = document.getElementById('tp-file-photo');
        if (photoInput) photoInput.addEventListener('change', async () => {
            const file = photoInput.files && photoInput.files[0];
            if (!file) return;
            setStatus('Uploading photo…', true);
            try {
                const fd = new FormData();
                fd.append('file', file);
                const res = await fetch(API_BASE + '/api/themes/photo', { method: 'POST', body: fd });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(data.detail || ('HTTP ' + res.status));
                setStatus('✅ Photo background applied!', true);
                setPhotoTheme('photo-' + Date.now(), data.url);
                renderThemesPage();
            } catch (err) {
                setStatus('❌ ' + (err.message || 'Upload failed'), false);
            } finally {
                photoInput.value = '';
            }
        });

        // Remove photo background.
        const clearBtn = document.getElementById('tp-photo-clear');
        if (clearBtn) clearBtn.addEventListener('click', () => {
            if (typeof clearPhotoTheme === 'function') { clearPhotoTheme(); }
            setStatus('Photo background removed.', true);
            renderThemesPage();
        });
    }

    // Certificate button on home.
    const homeCertBtn = document.getElementById('home-cert-btn');
    if (homeCertBtn) homeCertBtn.addEventListener('click', printUnitCertificate);
    const homeReportBtn = document.getElementById('home-report-btn');
    if (homeReportBtn) homeReportBtn.addEventListener('click', openProgressReport);
    const reportClose = document.getElementById('report-close-btn');
    if (reportClose) reportClose.addEventListener('click', () => document.getElementById('report-modal').classList.add('hidden'));
    const reportPrint = document.getElementById('report-print-btn');
    if (reportPrint) reportPrint.addEventListener('click', () => window.print());
    document.addEventListener('keydown', e => {
        const m = document.getElementById('report-modal');
        if (e.key === 'Escape' && m && !m.classList.contains('hidden')) m.classList.add('hidden');
    });




    // Tom speaks only on click - no auto-greetings on load.
    console.log('Typing trainer initialized.');
});
