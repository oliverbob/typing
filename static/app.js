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

    let state = { currentLessonIndex: 0, text: "", input: "", startTime: null, isTestRunning: false, activeLesson: null };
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
        if (!state.isTestRunning && inputFieldEl.value.length > 0) { state.isTestRunning = true; state.startTime = new Date(); sessionStartMs = Date.now(); comboCount = 0; prevInputLen = 0; }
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
        if (state.input.length >= state.text.length) { state.isTestRunning = false; inputFieldEl.blur(); showResults(); }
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
        const fill = document.getElementById('pet-fill');
        if (avatar) avatar.textContent = st.emoji;
        if (nameEl) nameEl.textContent = st.name + (next ? ` · ${xp}/${next.min} XP` : ' · MAX');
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
        const lesson = state.activeLesson || lessons[state.currentLessonIndex];
        if (!lesson) return;
        const finalWpm = parseInt(wpmEl.textContent);
        const finalAcc = parseInt(accuracyEl.textContent);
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
        if (lesson.isChallenge && lesson.pit) {
            const won = pitState.lives > 0;
            if (won) { pitWin(); }
            else { resultsMessageEl.textContent = `You fell into the pit after ${pitState.crossings} crossings. The bridge was there — watch those letters!`; resultsMessageEl.className = 'fail'; }
            petAddXp(won ? 50 : 5);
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
                nextLessonBtn.classList.add('hidden');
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
        easy:   { wpm: 0.6,  acc: -6 },
        normal: { wpm: 1.0,  acc: 0 },
        hard:   { wpm: 1.6,  acc: 3 },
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
        if (difficulty === "hard") {
            if (!missionNo) return lesson.text;
            const pool = HARD_TEXT[missionNo];
            return pool ? pickPassage(pool, 'hard' + missionNo) : lesson.text;
        }
        return lesson.text;
    }
    let difficulty = 'normal';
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
        const line = diff === 'hard' ? 'Hard mode! Roar some speed! 🔥' : diff === 'easy' ? 'Easy does it. 🌱' : "Let's type! 🌿";
        buddySay(line, 2500);
    }

    function renderProgress(p) {
        if (!p) return;
        const passedCount = Object.entries(p.per_lesson || {}).filter(([k, e]) => k !== '-1' && k !== '-3' && e.passed).length;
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
        return Object.entries((p && p.per_lesson) || {}).filter(([k, e]) => k !== '-1' && k !== '-3' && e.passed).length;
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
        if (al && al.isLearn) loadLearnStep(al.learnStep);
        else loadLesson(state.currentLessonIndex);
    }
    restartBtn.addEventListener('click', () => {
        const al = state.activeLesson;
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
    // ======================================================================
    // ===== Home screen (typing.com style lessons browser) =====
    // ======================================================================
    const homeScreen = document.getElementById('home-screen');
    const gameContainerEl = document.querySelector('.container');

    // Tree levels: name + XP threshold (levels grow as you pass missions/steps).
    const TREE_LEVELS = ['Sapling', 'Typing Tree', 'Blooming Tree', 'Fruitful Tree', 'Jungle Master'];
    function treeLevelFor(xp) {
        let lvl = 0;
        // ~100 XP per level keeps the tree moving at a kid-friendly pace.
        while (lvl < TREE_LEVELS.length - 1 && xp >= (lvl + 1) * 100) lvl++;
        return lvl;
    }

    function homeTotalXp() {
        // XP = passed curriculum steps + passed missions + sessions bonus.
        try {
            const steps = JSON.parse(localStorage.getItem('typing.learn') || '[]').length;
            const p = JSON.parse(localStorage.getItem('typing.progress.' + (currentUserId() || 'guest')) || '{}');
            const missions = Object.entries(p.per_lesson || {}).filter(([k, e]) => k !== '-1' && k !== '-3' && e.passed).length;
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

    function renderHome() {
        if (!homeScreen) return;
        const p = homeStats();
        const xp = homeTotalXp();
        const lvl = treeLevelFor(xp);
        const nextAt = (lvl + 1) * 100;
        const pct = lvl >= TREE_LEVELS.length - 1 ? 100 : Math.round(((xp - lvl * 100) / 100) * 100);

        document.getElementById('home-tree-label').textContent = `${TREE_LEVELS[lvl]} (${lvl + 1}/${TREE_LEVELS.length})`;
        document.getElementById('home-progress-fill').style.width = pct + '%';
        document.getElementById('home-progress-text').textContent =
            lvl >= TREE_LEVELS.length - 1 ? 'Max level reached! 🎉' : `${nextAt - xp} xp to the next level`;

        document.getElementById('hs-wpm').textContent = p.best_wpm || 0;
        document.getElementById('hs-acc').textContent = p.best_accuracy || 100;
        document.getElementById('hs-time').textContent = fmtMinutes(p.total_practice_seconds);
        document.getElementById('home-streak-days').textContent = p.streak_days || 0;

        // Daily goal ring (15 min target, live timer while typing).
        updateDailyGoal();

        // Sidebar: curriculum steps.
        const sidebar = document.getElementById('home-sidebar');
        sidebar.querySelectorAll('.home-lesson-item, .home-sub-h').forEach(el => el.remove());
        const done = (() => { try { return JSON.parse(localStorage.getItem('typing.learn') || '[]'); } catch (e) { return []; } })();
        // Insert after the first h3, preserving curriculum order.
        const firstH3 = sidebar.querySelector('h3');
        let anchor = firstH3 ? firstH3.nextSibling : null;
        CURRICULUM.forEach((c, i) => {
            const item = document.createElement('div');
            item.className = 'home-lesson-item' + (done.includes(i) ? ' done' : '');
            item.innerHTML = `<span>Learn the Keys ${i + 1}<span class="home-sub">${c.title}</span></span>
                <span class="play-chip"><i class="fas ${done.includes(i) ? 'fa-check' : 'fa-play'}"></i></span>`;
            item.addEventListener('click', () => startLearnFromHome(i));
            sidebar.insertBefore(item, anchor);
            anchor = item.nextSibling;
        });

        // Missions item click → mission map.
        const missionsItem = document.getElementById('home-missions-item');
        if (missionsItem && !missionsItem._wired) {
            missionsItem._wired = true;
            missionsItem.addEventListener('click', () => { renderMap(); document.getElementById('map-modal').classList.remove('hidden'); });
        }

        // Panel: unit progress + lesson cards for current tab.
        renderHomePanel();
        updateCertButton();
    }

    // ---- Unit certificate ----
    // Splits the curriculum into units (like typing.com) and prints a
    // certificate when the current unit is fully passed.
    const UNIT_NAMES = ['Unit 1 — Getting Started', 'Unit 2 — Top & Bottom Rows', 'Unit 3 — Sentences & Numbers'];
    function unitForStep(i) { return Math.floor(i / 5); }
    function homeUnitName() {
        const done = (() => { try { return JSON.parse(localStorage.getItem('typing.learn') || '[]'); } catch (e) { return []; } })();
        const firstUndone = CURRICULUM.findIndex((_, i) => !done.includes(i));
        const u = firstUndone === -1 ? unitForStep(CURRICULUM.length - 1) : unitForStep(firstUndone);
        return UNIT_NAMES[Math.min(u, UNIT_NAMES.length - 1)];
    }
    // ============ Progress report (printable) ============
    function buildProgressReport() {
        const p = homeStats();
        const learned = (() => { try { return JSON.parse(localStorage.getItem('typing.learn') || '[]'); } catch (e) { return []; } })();
        const per = p.per_lesson || {};
        const xp = homeTotalXp();
        const lvl = treeLevelFor(xp);
        const passedMissions = lessons.map((L, i) => !!(per[String(i)] && per[String(i)].passed));
        const passedCount = passedMissions.filter(Boolean).length;
        const gamesBest = (() => {
            try { return JSON.parse(localStorage.getItem('typing.games.best') || '{}'); } catch (e) { return {}; }
        })();
        const esc = t => String(t).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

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

        const total = passedCount + learned.length;
        const overallPct = Math.min(100, Math.round(total / (lessons.length + CURRICULUM.length) * 100));

        return `
        <div class="rp-summary">
            <div class="rp-card"><div class="rp-num">${xp}</div><div>XP · ${esc(TREE_LEVELS[lvl])}</div></div>
            <div class="rp-card"><div class="rp-num">${overallPct}%</div><div>Course complete</div></div>
            <div class="rp-card"><div class="rp-num">${passedCount}/${lessons.length}</div><div>Missions passed</div></div>
            <div class="rp-card"><div class="rp-num">${learned.length}/${CURRICULUM.length}</div><div>Learn steps</div></div>
            <div class="rp-card"><div class="rp-num">${p.best_wpm || 0}</div><div>Best WPM</div></div>
            <div class="rp-card"><div class="rp-num">${p.best_accuracy || 100}%</div><div>Best accuracy</div></div>
            <div class="rp-card"><div class="rp-num">${p.streak_days || 0}</div><div>Day streak</div></div>
            <div class="rp-card"><div class="rp-num">${formatDuration(p.total_practice_seconds || 0)}</div><div>Practice time</div></div>
        </div>
        <h3>Missions</h3>
        <table class="rp-table"><thead><tr><th>#</th><th>Mission</th><th>Target</th><th>Best WPM</th><th>Best Acc</th><th>Attempts</th><th>Status</th></tr></thead>
        <tbody>${missionRows}</tbody></table>
        <h3>Learn to Type steps</h3>
        <table class="rp-table"><thead><tr><th>Step</th><th>Title</th><th>Status</th></tr></thead>
        <tbody>${learnRows}</tbody></table>
        <h3>Best game scores</h3>
        <table class="rp-table"><thead><tr><th>Game</th><th>Best</th></tr></thead>
        <tbody>${gameRows}</tbody></table>`;
    }

    function openProgressReport() {
        const modal = document.getElementById('report-modal');
        const body = document.getElementById('report-body');
        if (!modal || !body) return;
        body.innerHTML = buildProgressReport();
        modal.classList.remove('hidden');
    }

    function printUnitCertificate() {
        const done = (() => { try { return JSON.parse(localStorage.getItem('typing.learn') || '[]'); } catch (e) { return []; } })();
        const p = homeStats();
        const unit = homeUnitName();
        const stepsDone = CURRICULUM.map((_, i) => i).filter(i => done.includes(i)).length;
        const name = currentUserId() || 'Typing Student';
        const today = new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
        const w = document.getElementById('cert-print-window');
        if (w) w.remove();
        const win = window.open('', 'cert-print-window');
        if (!win) { alert('Please allow pop-ups for this site to print the certificate.'); return; }
        win.document.write(`<!DOCTYPE html><html><head><title>Typing Certificate</title>
<style>
  @page { size: landscape; margin: 0; }
  body { font-family: Georgia, 'Times New Roman', serif; margin: 0; padding: 0; background: #fff; }
  .cert { width: 100%; height: 100vh; box-sizing: border-box; padding: 34px; }
  .frame { border: 6px double #1d6fa5; border-radius: 14px; height: 100%; box-sizing: border-box;
           padding: 30px 50px; text-align: center; position: relative; background:
           linear-gradient(135deg, #fdfaf1 0%, #ffffff 50%, #fdfaf1 100%); }
  h1 { font-size: 40px; margin: 6px 0 2px; color: #1d6fa5; letter-spacing: 2px; }
  h2 { font-size: 20px; margin: 0 0 18px; color: #444; font-weight: normal; }
  .name { font-size: 44px; font-style: italic; color: #111; margin: 10px 0; }
  .name-line { border-bottom: 2px solid #999; width: 60%; margin: 0 auto 18px; padding-bottom: 6px; }
  .unit { font-size: 22px; font-weight: bold; color: #1d6fa5; margin: 8px 0; }
  .stats { font-size: 16px; color: #555; margin: 14px 0; }
  .sign { display: flex; justify-content: space-around; margin-top: 42px; }
  .sign div { border-top: 2px solid #333; width: 220px; padding-top: 6px; font-size: 15px; color: #333; }
  .seal { position: absolute; right: 70px; bottom: 55px; width: 95px; height: 95px; border-radius: 50%;
          background: radial-gradient(circle at 35% 35%, #ffe27a, #f5b942); border: 3px solid #d99a1f;
          display: flex; align-items: center; justify-content: center; font-size: 42px; }
  .stars { font-size: 26px; color: #f5b942; letter-spacing: 6px; }
</style></head><body><div class="cert"><div class="frame">
  <h1>🏆 TYPING CERTIFICATE 🏆</h1>
  <h2>This certifies that</h2>
  <div class="name-line"><div class="name">${name}</div></div>
  <h2>has successfully completed</h2>
  <div class="unit">${unit}</div>
  <div class="stars">★ ★ ★ ★ ★</div>
  <div class="stats">${stepsDone} of ${CURRICULUM.length} lessons passed · Best speed ${p.best_wpm || 0} WPM · Best accuracy ${p.best_accuracy || 100}% · ${today}</div>
  <div class="sign">
    <div>Instructor — Tom</div>
    <div>Date — ${today}</div>
  </div>
  <div class="seal">🥇</div>
</div></div>
<script>
  window.onload = function () { setTimeout(function () { window.print(); }, 300); };
  <\/script>
</body></html>`);
        win.document.close();
    }
    function updateCertButton() {
        const btn = document.getElementById('home-cert-btn');
        if (!btn) return;
        const done = (() => { try { return JSON.parse(localStorage.getItem('typing.learn') || '[]'); } catch (e) { return []; } })();
        const pct = Math.round((done.length / CURRICULUM.length) * 100);
        // Certificate unlocks per unit: printable once the unit you are working on is fully passed,
        // or once the whole course is done.
        const u = (() => {
            const firstUndone = CURRICULUM.findIndex((_, i) => !done.includes(i));
            return firstUndone === -1 ? unitForStep(CURRICULUM.length - 1) : unitForStep(firstUndone);
        })();
        const unitIdx = Math.min(u, UNIT_NAMES.length - 1);
        const unitSteps = CURRICULUM.map((_, i) => i).filter(i => unitForStep(i) === unitIdx);
        const unitPassed = unitSteps.every(i => done.includes(i));
        btn.classList.toggle('ready', unitPassed);
        btn.title = unitPassed ? 'Print your certificate for this unit!' :
            `Pass every lesson in ${UNIT_NAMES[unitIdx]} to unlock (${unitSteps.filter(i => done.includes(i)).length}/${unitSteps.length} done)`;
    }

    function renderHomePanel() {
        const done = (() => { try { return JSON.parse(localStorage.getItem('typing.learn') || '[]'); } catch (e) { return []; } })();
        const pct = Math.round((done.length / CURRICULUM.length) * 100);
        document.getElementById('home-panel-fill').style.width = pct + '%';
        document.getElementById('home-panel-pct').textContent = pct + '% Complete';
        document.getElementById('home-panel-title').textContent = 'Starting Out';

        const box = document.getElementById('home-panel-lessons');
        box.innerHTML = '';
        CURRICULUM.forEach((c, i) => {
            const isDone = done.includes(i);
            const card = document.createElement('div');
            card.className = 'home-lesson-card';
            card.innerHTML = `
                <div class="home-lesson-num">${i + 1}</div>
                <div class="home-lesson-main">
                    <div class="home-lesson-name">${c.title}</div>
                    <div class="home-lesson-meta">
                        <span>Target: ${c.targetWpm} WPM</span><span>${c.targetAcc}% Acc</span>
                        <span>${isDone ? '✓ Passed' : 'Not started'}</span>
                    </div>
                    <div class="home-lesson-segs">${'<span class="done"></span>'.repeat(isDone ? 5 : 0)}${'<span></span>'.repeat(isDone ? 0 : 5)}</div>
                </div>
                <button class="home-restart-btn"><i class="fas fa-${isDone ? 'rotate-right' : 'play'}"></i> ${isDone ? 'Restart' : 'Start'}</button>`;
            card.querySelector('button').addEventListener('click', () => startLearnFromHome(i));
            box.appendChild(card);
        });
    }

    function startLearnFromHome(step) {
        if (!homeScreen) return;
        homeScreen.classList.add('home-hidden');
        gameContainerEl.classList.remove('home-hidden');
        enterLearn(step);
        if (typeof inputFieldEl !== 'undefined' && inputFieldEl) inputFieldEl.focus();
    }

    function showHomeScreen() {
        if (!homeScreen) return;
        gameContainerEl.classList.add('home-hidden');
        homeScreen.classList.remove('home-hidden');
        renderHome();
        if ('speechSynthesis' in window) { try { window.speechSynthesis.cancel(); } catch (e) {} }
    }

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
        showHomeScreen();
        gameContainerEl.classList.remove('home-hidden');
        homeScreen.classList.add('home-hidden');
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
        else startWordRain();
        setTimeout(() => { const inp = document.getElementById('minigame-input'); if (inp) inp.focus(); }, 60);
    }

    function closeMiniGame() {
        const overlay = document.getElementById('minigame-overlay');
        if (overlay) overlay.classList.add('hidden');
        if (miniGame.raf) cancelAnimationFrame(miniGame.raf);
        miniGame.raf = null;
        miniGame.active = null;
        miniGame.tryWord = null;
        showHomeScreen();
        // Re-open the games tab so the player stays in the games area.
        const gamesBtn = document.querySelector('.home-nav button[data-tab="games"]');
        if (gamesBtn) gamesBtn.click();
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

    // Nav tabs (cosmetic except Games/Themes which do something real).
    document.querySelectorAll('.home-nav button').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.home-nav button').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            const tab = btn.dataset.tab;
            const gamesBox = document.getElementById('home-games');
            const progBox = document.getElementById('home-progress-page');
            const themesBox = document.getElementById('home-themes-page');
            const panelBox = document.querySelector('.home-panel');
            if (tab === 'progress' && progBox) {
                // Show the dedicated progress page.
                gamesBox.classList.add('home-hidden');
                if (panelBox) panelBox.classList.add('home-hidden');
                renderProgressPage();
                progBox.classList.remove('home-hidden');
                return;
            }
            if (tab === 'themes' && themesBox) {
                // Show the dedicated themes page.
                gamesBox.classList.add('home-hidden');
                if (progBox) progBox.classList.add('home-hidden');
                if (panelBox) panelBox.classList.add('home-hidden');
                renderThemesPage();
                themesBox.classList.remove('home-hidden');
                return;
            }
            if (progBox) progBox.classList.add('home-hidden');
            if (themesBox) themesBox.classList.add('home-hidden');
            if (panelBox) panelBox.classList.remove('home-hidden');
            if (tab === 'games' || tab === 'tests' || tab === 'pets' || tab === 'themes') {
                if (tab === 'games' && !gamesBox.dataset.filled) {
                    gamesBox.dataset.filled = '1';
                    gamesBox.innerHTML = `
                        <div class="home-game-card" data-game="catcher"><span class="gg">🍎</span>Word Catcher</div>
                        <div class="home-game-card" data-game="rain"><span class="gg">🌧</span>Word Rain</div>
                        <div class="home-game-card" data-game="pit"><span class="gg">🌋</span>Pit Run</div>
                        <div class="home-game-card" data-game="race"><span class="gg">🐆</span>Cheetah Race</div>
                        <div class="home-game-card" data-game="daily"><span class="gg">🌟</span>Daily Challenge</div>
                        <div class="home-game-card" data-game="custom"><span class="gg">✏️</span>Type Your Own</div>`;
                    gamesBox.querySelectorAll('.home-game-card').forEach(gc => {
                        gc.addEventListener('click', () => {
                            showHomeScreen();
                            const g = gc.dataset.game;
                            if (g === 'pit') { document.getElementById('pit-modal').classList.remove('hidden'); }
                            else if (g === 'catcher') { openMiniGame('catcher'); }
                            else if (g === 'rain') { openMiniGame('rain'); }
                            else if (g === 'daily') { document.getElementById('daily-btn').click(); }
                            else if (g === 'custom') { document.getElementById('custom-modal').classList.remove('hidden'); }
                            else if (g === 'race') { loadLesson(0); }
                        });
                    });
                }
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
            return `<div class="tp-card${active ? ' active' : ''}" data-theme="${esc(id)}">
                ${preview}
                <div class="tp-name">${t.emoji ? t.emoji + ' ' : ''}${esc(t.label || id)}</div>
                <div class="tp-status">${active ? '✓ In use' : 'Click to apply'}</div>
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

    // Theme button on home opens the theme picker.
    const homeThemeBtn = document.getElementById('home-theme-btn');
    if (homeThemeBtn) homeThemeBtn.addEventListener('click', () => {
        document.getElementById('theme-modal').classList.remove('hidden');
    });
    // Username click → auth modal.
    const homeUsername = document.getElementById('home-username');
    if (homeUsername) homeUsername.addEventListener('click', () => showAuthModal('login'));

    // "Exit to Home" button injected into the lesson info bar.
    if (lessonTitleEl && lessonTitleEl.parentNode && !document.getElementById('exit-home-btn')) {
        const exitBtn = document.createElement('button');
        exitBtn.id = 'exit-home-btn';
        exitBtn.innerHTML = '<i class="fas fa-home"></i> Home';
        exitBtn.title = 'Back to the lesson home page';
        exitBtn.style.cssText = 'margin-left:12px;border:none;background:#29a3dd;color:#fff;border-radius:8px;padding:6px 14px;font-weight:700;cursor:pointer;font-family:inherit;';
        exitBtn.addEventListener('click', showHomeScreen);
        lessonTitleEl.parentNode.insertBefore(exitBtn, lessonTitleEl.nextSibling);
    }

    // Boot: land on the home screen first (like typing.com).
    showHomeScreen();

    // Tom speaks only on click - no auto-greetings on load.
    console.log('Typing trainer initialized.');
});
