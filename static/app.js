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
    const resultsHomeBtn = document.getElementById('results-home-btn');
    const hourHand = document.getElementById('hour-hand');
    const minuteHand = document.getElementById('minute-hand');
    const secondHand = document.getElementById('second-hand');
    const progressPieChartEl = document.getElementById('progress-pie-chart');
    const progressPieTextEl = document.getElementById('progress-pie-text');
    const toastNotification = document.getElementById('toast-notification');
    const toastIcon = document.getElementById('toast-icon');
    const toastMessage = document.getElementById('toast-message');

    // Timed-test support
    let testDurationMs = 0;
    let testDeadlineAt = 0;
    setInterval(() => {
        if (testDeadlineAt && state.isTestRunning && Date.now() >= testDeadlineAt) {
            testDeadlineAt = 0;
            if (state.activeLesson && state.activeLesson.isMaster) {
                const ri = (masterGet(MASTER_KEY + '.round', 1) || 1) - 1;
                masterFail(`\u23F1 Time's up on ${MASTER_ROUNDS[ri] ? MASTER_ROUNDS[ri].name : 'the round'}! The clock is merciless.`, ri);
            } else {
                endTestEarly();
            }
        }
    }, 250);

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
        toastTimeout = setTimeout(() => { toastNotification.classList.remove('show'); }, 6000);
    }

    // Dismiss button on the toast banner.
    (function () {
        const closeBtn = document.getElementById('toast-close');
        if (closeBtn) closeBtn.addEventListener('click', () => {
            clearTimeout(toastTimeout);
            toastNotification.classList.remove('show');
        });
    })();

    // Keep the toast out of the way while a modal (results, shop, etc.) is open,
    // so it can never overlap or be overlapped by dialogs.
    const _modalObserver = new MutationObserver(() => {
        const anyModalOpen = document.querySelector(
            '.modal-overlay:not(.hidden), #results-modal:not(.hidden), .modal:not(.hidden)'
        );
        document.body.classList.toggle('modal-open', !!anyModalOpen);
    });
    _modalObserver.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });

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
        const qbox0 = document.getElementById('bible-qbox'); if (qbox0) qbox0.classList.add('hidden');
        state.activeLesson = lesson;
        state.text = lessonTextFor(lesson, state.currentLessonIndex);
        state.input = "";
        state.startTime = null;
        state.isTestRunning = false;
        sessionStartMs = null;
        comboCount = 0; prevInputLen = 0;
        lastWpmMilestone = 0; accWarned = false;
        testDurationMs = 0; testDeadlineAt = 0;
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
        let inputChars = state.input.split('');
        // Puzzle mode: render completed words as fully correct (they were
        // typed correctly); the scramble shows through only where not yet solved.
        if (state.activeLesson && state.activeLesson.isPuzzle && puzzleShadow.done > 0) {
            const words = state.text.split(' ');
            let pos = 0;
            for (let w = 0; w < puzzleShadow.done && w < words.length; w++) {
                // Mark every char of this word as typed correctly.
                for (let c = pos; c < pos + words[w].length && c < inputChars.length; c++) {
                    inputChars[c] = words[w][c - pos];
                }
                pos += words[w].length + 1; // + space
            }
        }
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

    // ---- Top Problem Keys: track which keys are hardest to hit ----
    function problemKeys() {
        try { return JSON.parse(localStorage.getItem('typing.problem_keys') || '{}'); } catch (e) { return {}; }
    }
    function saveProblemKeys(m) { try { localStorage.setItem('typing.problem_keys', JSON.stringify(m)); } catch (e) {} }
    function trackProblemKey(ch) {
        if (!ch || /\s/.test(ch)) return;
        const m = problemKeys();
        const k = ch.toLowerCase();
        m[k] = (m[k] || 0) + 1;
        saveProblemKeys(m);
    }
    function resetProblemKeys() {
        saveProblemKeys({});
        renderProblemKeys();
        if (typeof toast === 'function') toast('Problem keys reset ✨');
    }
    // Build a drill lesson around the worst keys: a word for each miss-heavy key.
    function problemKeysLesson(keys) {
        const rows = 'qwertyuiopasdfghjklzxcvbnm'.split('');
        const words = [];
        keys.forEach(k => {
            const i = rows.indexOf(k);
            const w = i >= 0 ? rows[(i + 7) % rows.length] : 's';
            words.push(k + k + w + k + ' ' + w + k + w + k);
        });
        const text = words.slice(0, 6).join(' ').trim();
        return {
            title: '🎯 Problem Keys Practice',
            quest: 'Special drill for your trickiest keys: ' + keys.join(', ').toUpperCase() + '. Eyes on these fingers!',
            text: text,
            targetWpm: 15, targetAcc: 95,
            isChallenge: true, problemDrill: true,
        };
    }
    function startProblemKeysPractice() {
        const top = Object.entries(problemKeys()).sort((a, b) => b[1] - a[1]).slice(0, 4).map(e => e[0]);
        if (!top.length) return;
        const hs = document.getElementById('home-screen');
        if (hs) hs.classList.add('home-hidden');
        const cont = document.querySelector('.container');
        if (cont) cont.classList.remove('home-hidden');
        startLesson(problemKeysLesson(top));
    }

    // Puzzle input: the player types the ANSWER words while the screen shows
    // the scrambled text. state.input is kept as a "mirror" of completed
    // progress so the existing WPM/accuracy/progress machinery works.
    function handlePuzzleInput(newVal) {
        const ans = puzzleCurrentAnswer();
        const scrambledWords = state.text.split(' ');
        const done = puzzleShadow.done;
        // Validate: every char must match the answer prefix.
        let ok = true;
        for (let i = 0; i < newVal.length && i < ans.length; i++) {
            if (newVal[i] !== ans[i]) { ok = false; break; }
        }
        if (newVal.length > ans.length) ok = false;
        if (!ok) {
            // Keep only the longest valid prefix.
            let cut = 0;
            while (cut < newVal.length && cut < ans.length && newVal[cut] === ans[cut]) cut++;
            inputFieldEl.value = newVal.slice(0, cut);
            if (cut < newVal.length) {
                comboCount = 0; updateComboDisplay();
                tomReact('typo'); playFailSound();
                trackProblemKey(ans[cut]);
            }
        } else {
            puzzleShadow.typed = newVal;
        }
        // Did they just complete the current word?
        const completed = puzzleShadow.typed.length === ans.length && puzzleShadow.typed === ans && newVal.length === ans.length;
        if (completed) {
            puzzleShadow.done++;
            puzzleShadow.typed = '';
            if (typeof coinsAdd === 'function') coinsAdd(2);
            if (typeof playBadgeSound === 'function') playBadgeSound();
        }
        // Mirror state.input: completed words fully, current word partially.
        let mirror = '';
        for (let w = 0; w < puzzleShadow.done; w++) {
            if (mirror) mirror += ' ';
            mirror += scrambledWords[w] || 'x'.repeat((puzzleShadow.words[w] || '').length);
        }
        if (puzzleShadow.done < scrambledWords.length && puzzleShadow.typed.length) {
            if (mirror) mirror += ' ';
            mirror += 'x'.repeat(puzzleShadow.typed.length);
        }
        state.input = mirror;
        renderText(); updateStats();
        if (puzzleIsComplete()) {
            // Fill the remaining scramble so progress reads 100%.
            let full = '';
            for (let w = 0; w < scrambledWords.length; w++) full += (w ? ' ' : '') + scrambledWords[w];
            state.input = full;
            renderText();
            state.isTestRunning = false;
            inputFieldEl.blur();
            updateProgressPie(100);
            showResults();
        }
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
        if (al0 && al0.lava) {
            const v1 = inputFieldEl.value;
            for (let i = 0; i < v1.length; i++) {
                if (v1[i] !== state.text[i]) { lavaFall(i); return; }
            }
        }
        const newVal = inputFieldEl.value;
        if (newVal.length === 0) hintUsed = false;
        const alP = state.activeLesson;
        if (alP && alP.isPuzzle) {
            handlePuzzleInput(newVal);
            return;
        }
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
                if (typeof coinsAdd === 'function') coinsAdd(1); // 1 coin per correct keystroke
            } else {
                comboCount = 0;
                updateComboDisplay();
                if (state.isTestRunning) tomReact('typo');
                trackProblemKey(state.text[idx]);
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
            if (state.activeLesson && state.activeLesson.isMaster) { masterCompleteRound(); return; }
            if (state.activeLesson && state.activeLesson.isTest) { testDeadlineAt = 0; endTestEarly(); return; }
            state.isTestRunning = false; inputFieldEl.blur(); showResults();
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

    // ---- Lava Leap: second runner — hop the lava rocks, wrong letter = scorch ----
    const lavaState = { active: false, lives: 3, hops: 0, total: 0, lesson: null };
    const lavaHud = document.createElement('div');
    lavaHud.id = 'lava-hud';
    lavaHud.className = 'hidden';
    textDisplayEl.parentNode.insertBefore(lavaHud, textDisplayEl);
    function lavaRender() {
        lavaHud.innerHTML = `<span class="pit-lives">${'\u{1FAA8}'.repeat(lavaState.lives)}${'\u{1F525}'.repeat(3 - lavaState.lives)}</span>` +
            `<span class="pit-score">Rocks cleared: ${lavaState.hops}/${lavaState.total}</span>`;
    }
    function lavaStart() {
        const words = Array.from({ length: 12 }, () => pick(LAVA_WORDS));
        const sentences = [];
        for (let i = 0; i < 6; i++) sentences.push(words.slice(i * 2, i * 2 + 2).join(' ') + '.');
        const text = sentences.join(' ');
        lavaState.active = true; lavaState.lives = 3; lavaState.hops = 0;
        lavaState.total = sentences.length;
        lavaState.lesson = {
            title: '\u{1F30B} Lava Leap', quest: '', text: text,
            targetWpm: 1000, targetAcc: 100, isChallenge: true, lava: true,
        };
        lavaRender();
        lavaHud.classList.remove('hidden');
        startLesson(lavaState.lesson);
    }
    const LAVA_WORDS = ['lava','ember','flame','stone','leap','hop','ash','rock','heat','magma','crater','spark','blaze','steam','boulder','glim','char','sear','ridge','molten','cinder','scorch','vault','spring','dodge','surge','burst','flare','cliff','ledge'];
    function lavaFall(idx) {
        lavaState.lives--;
        playFailSound();
        lavaHud.classList.add('shake');
        setTimeout(() => lavaHud.classList.remove('shake'), 350);
        inputFieldEl.value = inputFieldEl.value.slice(0, idx);
        state.input = inputFieldEl.value;
        prevInputLen = state.input.length;
        renderText();
        lavaRender();
        gemmaSpeak(pick(['Ouch — hot lava!', 'Scorched!', 'Watch the flame!']), { duration: 2500 });
        if (lavaState.lives <= 0) {
            state.isTestRunning = false;
            inputFieldEl.blur();
            setTimeout(showResults, 350);
        }
    }
    function lavaWin() {
        lavaState.active = false;
        playSuperStarSound();
        resultsMessageEl.textContent = lavaState.lives === 3
            ? 'You leaped every lava rock without a single scorch! Flawless! \u{1F30B}'
            : `You cleared all ${lavaState.total} lava rocks with ${lavaState.lives} boot${lavaState.lives === 1 ? '' : 's'} to spare! \u{1F30B}`;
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
    const PET_SPECIES = [
        { id: 'cat',     name: "Tom's Kitty",  cost: 0,   rarity: 'COMMON',    names: ["Tom's Egg", 'Hatchling', 'Kitty', 'Jungle Cat', 'Tiger', 'Mythic Cat'], emojis: ['\u{1F95A}', '\u{1F423}', '\u{1F431}', '\u{1F408}', '\u{1F405}', '\u{1F431}'] },
        { id: 'bunny',   name: 'Hopper',       cost: 60,  rarity: 'COMMON',    names: ['Egg', 'Baby Bunny', 'Bunny', 'Fast Hopper', 'Moon Rabbit', 'Celestial Rabbit'], emojis: ['\u{1F95A}', '\u{1F423}', '\u{1F430}', '\u{1F407}', '\u{1F430}', '\u{1F430}'] },
        { id: 'dog',     name: 'Woofster',     cost: 80,  rarity: 'RARE',      names: ['Egg', 'Puppy', 'Doggy', 'Good Boy', 'Wolf Dog', 'Alpha Wolf'], emojis: ['\u{1F95A}', '\u{1F423}', '\u{1F436}', '\u{1F415}', '\u{1F43A}', '\u{1F43A}'] },
        { id: 'fox',     name: 'Swiftfox',     cost: 100, rarity: 'RARE',      names: ['Egg', 'Kit', 'Fox', 'Silver Fox', 'Arctic Fox', 'Spirit Fox'], emojis: ['\u{1F95A}', '\u{1F423}', '\u{1F98A}', '\u{1F98A}', '\u{1F98A}', '\u{1F98A}'] },
        { id: 'panda',   name: 'Bamboo',       cost: 150, rarity: 'EPIC',      names: ['Egg', 'Cub', 'Panda', 'Big Panda', 'Kung Fu Panda', 'Golden Panda'], emojis: ['\u{1F95A}', '\u{1F423}', '\u{1F43C}', '\u{1F43C}', '\u{1F43C}', '\u{1F43C}'] },
        { id: 'unicorn', name: 'Stardust',     cost: 200, rarity: 'LEGENDARY', names: ['Egg', 'Foal', 'Baby Unicorn', 'Unicorn', 'Magic Unicorn', 'Celestial Unicorn'], emojis: ['\u{1F95A}', '\u{1F423}', '\u{1F984}', '\u{1F984}', '\u{1F984}', '\u{1F984}'] },
        { id: 'dragon',  name: 'Ember',        cost: 250, rarity: 'LEGENDARY', names: ['Egg', 'Hatchling', 'Baby Dragon', 'Young Dragon', 'Fire Dragon', 'Elder Dragon'], emojis: ['\u{1F95A}', '\u{1F423}', '\u{1F409}', '\u{1F409}', '\u{1F432}', '\u{1F432}'] },
    ];
    function petsOwned() { const o = storeGet('typing.pets.owned', null); return Array.isArray(o) ? o : ['cat']; }
    function petSpeciesId() { const v = storeGet('typing.pet.species', null); return (v && PET_SPECIES.some(s => s.id === v)) ? v : 'cat'; }
    function petSpecies() { return PET_SPECIES.find(s => s.id === petSpeciesId()) || PET_SPECIES[0]; }
    function petStageInfo(stageIdx) {
        const sp = petSpecies();
        const base = PET_STAGES[Math.min(stageIdx, PET_STAGES.length - 1)];
        return { emoji: (sp.emojis && sp.emojis[stageIdx]) || base.emoji, name: (sp.names && sp.names[stageIdx]) || base.name };
    }
    function petAdopt(speciesId) {
        const sp = PET_SPECIES.find(s => s.id === speciesId);
        if (!sp) return false;
        const owned = petsOwned();
        if (owned.includes(speciesId)) { storeSet('typing.pet.species', speciesId); petRender(false); renderPetsPage(); return true; }
        if (!coinsSpend(sp.cost)) { showToast(`Not enough coins! You need ${sp.cost - coinsGet()} more. \u{1FA99}`, 'error'); playFailSound(); return false; }
        owned.push(speciesId);
        storeSet('typing.pets.owned', owned);
        storeSet('typing.pet.species', speciesId);
        playBadgeSound(); confettiBurst(60);
        showToast(`${(sp.emojis && sp.emojis[2]) || '\u{1F43E}'} ${sp.name} adopted and equipped!`, 'success');
        petRender(false); renderPetsPage();
        return true;
    }
    function petGet(key, dflt) { try { const v = localStorage.getItem(key); return v === null ? dflt : +v; } catch (e) { return dflt; } }
    function petStageFor(xp) {
        let idx = 0;
        PET_STAGES.forEach((st, i) => { if (xp >= st.min) idx = i; });
        return idx;
    }
    function petRender(celebrate) {
        const xp = petGet('typing.pet.xp', 0);
        const idx = petStageFor(xp);
        const st = petStageInfo(idx);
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

    // ---- Pet follower: the pet follows you around while you type ----
    let petFollowOn = petGet('typing.pet.follow', 1) === 1;
    const petFollower = { x: window.innerWidth * 0.7, y: window.innerHeight - 120, flip: false };
    function petFollowerInit() {
        const el = document.getElementById('pet-follower');
        if (el && !el.dataset.wired) {
            el.dataset.wired = '1';
            el.addEventListener('click', () => {
                petRender(false);
                const stage = petStageInfo(petStageFor(petGet('typing.pet.xp', 0)));
                gemmaSpeak(`${stage.name} follows you!`, { duration: 2500 });
                el.style.transition = 'transform 0.3s ease';
                el.style.setProperty('translate', `${petFollower.x}px ${petFollower.y - 24}px`);
                setTimeout(() => { el.style.transition = ''; el.style.removeProperty('translate'); }, 350);
            });
        }
    }
    function petFollowerPlace() {
        const el = document.getElementById('pet-follower');
        if (!el) return;
        const stage = petStageInfo(petStageFor(petGet('typing.pet.xp', 0)));
        const img = el.querySelector('.pf-emoji');
        if (img && typeof window.petSpriteSvg === 'function') {
            const svg = window.petSpriteSvg(petSpeciesId(), petStageFor(petGet('typing.pet.xp', 0)));
            if (svg && img.dataset.svgKey !== svg) { img.innerHTML = svg; img.dataset.svgKey = svg; }
        }
        el.classList.toggle('hidden', !petFollowOn);
        el.classList.toggle('pf-flip', petFollower.flip);
        el.style.transform = `translate(${Math.round(petFollower.x)}px, ${Math.round(petFollower.y)}px)`;
    }
    // Follow the caret: hop toward the active typing spot, and toward the mouse
    // when idle, so the pet is always nearby while you type.
    let petTarget = null; // {x, y} in viewport coords
    function petCaretTarget() {
        const el = document.querySelector('#text-display .highlight, #text-display .current, .active-word')
                || document.getElementById('text-display');
        const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null;
        if (r && r.width) return { x: r.left + Math.min(r.width * 0.5, 260), y: Math.min(window.innerHeight - 70, r.bottom + 26) };
        return null;
    }
    function petStep() {
        if (petFollowOn) {
            const t = petTarget || petCaretTarget();
            if (t) {
                const dx = t.x - petFollower.x, dy = t.y - petFollower.y;
                const dist = Math.hypot(dx, dy);
                if (dist > 4) {
                    const speed = Math.min(14, Math.max(2.2, dist * 0.08)); // glide closer, slower when near
                    petFollower.x += (dx / dist) * speed;
                    petFollower.y += (dy / dist) * speed;
                    if (Math.abs(dx) > 6) { petFollower.flip = dx < 0; petFollowerPlace(); }
                }
            }
            petFollowerPlace();
        }
        requestAnimationFrame(petStep);
    }
    document.addEventListener('mousemove', (e) => {
        if (!petFollowOn) return;
        // gentle curiosity: drift toward the cursor, but stay out of the typing line
        petTarget = { x: e.clientX + 26, y: Math.min(window.innerHeight - 60, e.clientY + 40) };
    });
    function petFollowToggle() {
        petFollowOn = !petFollowOn;
        try { localStorage.setItem('typing.pet.follow', petFollowOn ? '1' : '0'); } catch (e) {}
        const btn = document.getElementById('pet-follow-btn');
        if (btn) btn.textContent = petFollowOn ? '🐾 Follow: ON' : '🐾 Follow: OFF';
        petFollowerPlace();
        showToast(petFollowOn ? 'Your pet will follow you while you type! 🐾' : 'Your pet will stay put. 🏠', 'info');
    }
    petFollowerInit();
    petFollowerPlace();
    requestAnimationFrame(petStep);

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
        if (lavaState.active) {
            let c = 0;
            for (let i = 0; i < state.input.length; i++) { if (state.text[i] === '.' && state.input[i] === '.') c++; }
            if (c !== lavaState.hops) { lavaState.hops = c; lavaRender(); }
        }
    }

    // ---------- Typing Puzzle: type the unscrambled words from memory ----------
    // The screen shows scrambled letters; the player types the real word.
    // state.input stays the scrambled target for WPM/progress display; a
    // shadow buffer holds what the player has typed, validated word by word.
    let puzzleShadow = { words: [], typed: '', done: 0 };
    function puzzleStart(lesson) {
        puzzleShadow.words = (lesson.puzzleWords || []).slice();
        puzzleShadow.typed = '';
        puzzleShadow.done = 0;
    }
    function puzzleCurrentAnswer() { return puzzleShadow.words[puzzleShadow.done] || ''; }
    // Validate keystrokes: typing must match the current answer word prefix;
    // a completed word (space or exact length) advances to the next word.
    function puzzleAccepts(newVal) {
        const ans = puzzleCurrentAnswer();
        if (!ans) return true;
        const typed = puzzleShadow.typed;
        // Never allow diverging from the answer.
        for (let i = 0; i < newVal.length && i < ans.length; i++) {
            if (newVal[i] !== ans[i]) return false;
        }
        if (newVal.length > ans.length) return false;
        if (newVal.length === ans.length && newVal !== typed && typed.length !== ans.length) {
            // Word completed exactly -> accept, then advance.
        }
        return true;
    }
    function puzzleCommit(newVal) {
        const ans = puzzleCurrentAnswer();
        if (newVal.length === ans.length && newVal === ans) {
            puzzleShadow.done++;
            puzzleShadow.typed = '';
        } else {
            puzzleShadow.typed = newVal;
        }
    }
    function puzzleIsComplete() {
        return puzzleShadow.done >= (puzzleShadow.words || []).length;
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
        const lessonIsLearnish = lesson.isLearn || lesson.isChallenge || lesson.isPuzzle;
        if (!passed || lessonIsLearnish) {
            if (resultsStarsEl) { resultsStarsEl.innerHTML = ''; resultsStarsEl.style.display = 'none'; }
        } else {
            if (resultsStarsEl) resultsStarsEl.style.display = '';
            renderStars(stars);
        }
        saveStars(stars);
        if (passed && typeof coinsAdd === 'function') {
            const bonus = 20 + stars * 15 + (finalWpm >= eff.wpm * 1.2 ? 15 : 0);
            coinsAdd(bonus);
            setTimeout(() => { if (typeof showToast === 'function') showToast(`🪙 +${bonus} coins earned!`, 'success'); }, 400);
        }
        // Offer a harder challenge when the mission was failed (unless already in Hard).
        if (tryHardBtn) {
            const canSuggestHard = !passed && difficulty !== 'hard' && !lesson.isLearn && !lesson.isChallenge;
            tryHardBtn.classList.toggle('hidden', !canSuggestHard);
        }
        if (!lesson.pit && !lesson.lava) petAddXp(passed ? (stars >= 3 ? 60 : stars === 2 ? 40 : 25) : 5);
        if (lesson.isChallenge && lesson.lava) {
            const won = lavaState.lives > 0;
            gameScoreForKey('lava', lavaState.hops);
            if (won) { lavaWin(); }
            else { resultsMessageEl.textContent = `The lava got you after ${lavaState.hops} rocks. Stick to the stones — watch those letters!`; resultsMessageEl.className = 'fail'; }
            petAddXp(won ? 50 : 5);
            nextLessonBtn.classList.add('hidden');
        } else if (lesson.isChallenge && lesson.pit) {
            const won = pitState.lives > 0;
            gameScoreForKey('pit', pitState.crossings);
            if (won) { pitWin(); }
            else { resultsMessageEl.textContent = `You fell into the pit after ${pitState.crossings} crossings. The bridge was there — watch those letters!`; resultsMessageEl.className = 'fail'; }
            petAddXp(won ? 50 : 5);
            nextLessonBtn.classList.add('hidden');
        } else if (lesson.isChallenge && lesson.isPuzzle) {
            nextLessonBtn.classList.add('hidden');
            const lvl = lesson.puzzleLevel || 'normal';
            gameScoreSubmit('puzzle.' + lvl, finalWpm);
            if (passed) {
                if (typeof coinsAdd === 'function') { coinsAdd(lesson.puzzleReward || 30); showToast(`\u{1FA99} +${lesson.puzzleReward || 30} coins — puzzle solved!`, 'success'); }
                if (typeof petAddXp === 'function') petAddXp(40);
                resultsMessageEl.textContent = `Puzzle solved! ${lvl.charAt(0).toUpperCase() + lvl.slice(1)} level cleared at ${finalWpm} WPM.`;
            } else {
                resultsMessageEl.textContent = `So close! Puzzle target was ${eff.wpm} WPM @ ${eff.acc}%. Unscramble those words!`;
            }
            resultsMessageEl.className = passed ? 'pass' : 'fail';
        } else if (lesson.isChallenge) {
            nextLessonBtn.classList.add('hidden');
            if (lesson.isDaily) gameScoreForKey('daily', finalWpm);
            if (lesson.isCustom) gameScoreForKey('custom', finalWpm);
            if (lesson.isCheetahRace) gameScoreForKey('race', finalWpm);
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
            if (lesson.isGauntlet) {
                const gIdx = lesson.gauntletRound;
                gauntletOutcome(lesson, passed, finalWpm, finalAcc);
                if (passed && gIdx < GAUNTLET.length - 1) {
                    resultsMessageEl.innerHTML = `${GAUNTLET[gIdx].emoji} <b>${GAUNTLET[gIdx].name}</b> cleared at ${finalWpm} WPM! Ready for the next round?`;
                    resultsMessageEl.className = 'pass';
                    nextLessonBtn.textContent = `Next Round \u27A1`;
                    nextLessonBtn.classList.remove('hidden');
                    nextLessonBtn.onclick = (ev) => { ev.stopPropagation(); resultsModal.classList.add('hidden'); startGauntlet(gIdx + 1); };
                } else if (passed) {
                    resultsMessageEl.innerHTML = `\u{1F3C6} <b>GAUNTLET CONQUERED!</b> ${finalWpm} WPM \u2014 you are an Applied Typing master!`;
                    nextLessonBtn.classList.add('hidden');
                } else {
                    resultsMessageEl.innerHTML = `Target was ${eff.wpm} WPM @ ${eff.acc}%. The gauntlet awaits your rematch!`;
                    nextLessonBtn.textContent = '\u{1F501} Rematch Round';
                    nextLessonBtn.classList.remove('hidden');
                    nextLessonBtn.onclick = (ev) => { ev.stopPropagation(); resultsModal.classList.add('hidden'); startGauntlet(gIdx); };
                }
            }
        } else if (lesson.isLearn) {
            if (passed) {
                markLearnDone(lesson.learnStep);
                const isLast = lesson.learnStep >= CURRICULUM.length - 1;
                resultsMessageEl.textContent = isLast
                    ? "You've learned every key group — amazing work! 🎓 You finished the course!"
                    : "Great job! Ready for the next keys?";
                resultsMessageEl.className = 'pass';
                // Offer to advance to the next step (was: button hidden — dead end)
                nextLessonBtn.textContent = isLast ? "Finish Course 🎓" : "Next Step →";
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
        hard:    { wpm: 1.6,  acc: 3 },
        extreme: { wpm: 3.0,  acc: 10 },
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
    // Extreme mode: symbol storms, numbers, quotes — maximum chaos per mission.
    const EXTREME_TEXT = {
        1: [
            "asdf jkl; qwer ~/` 1234 !@#$%^&*()_+ |{}[];':\",<.>?/=-0;",
            "if (x !== y) { return [42, -7.5, 0xDEAD]; } // $1,299.95 < 13.5%",
            "zzz xxx ccc vvv; the 0x7F byte; ~`!@#$; jinxed fjords & quartz foxes;",
        ],
        2: [
            "The quick brown fox jumps over 47 lazy dogs — BUT can it parse `sudo rm -rf /` at 120 WPM?!",
            "Waltzing, baffled sphinxes jived (23 times!) beneath #FF00AA while 9.876e-5 mol of xenon quaffed fizzy nectar...",
            "Pack MY box with 5 dozen LIQUOR JUGS; how vexingly quick daft zebras JUMP over the 42 sleeping vixens?!",
        ],
        2: [
            "The sophisticated critique of juxtapositions (see: fig. 4.2, p. 197) demanded EXTRAORDINARY typographic precision: $1,337.50, 42%, 2026-12-31.",
            "Ambidextrous bureaucrats synchronized their quantum juxtapositions; the xylophone's jazzy overture (Op. 42, in E♭ minor) baffled every skeptical, sophisticated critic...",
            "Subversive kaleidoscopic paradoxes of velvety twilight crystallized: 3.5 kg @ $12.75/kg, 42% tax, due 5:30 PM — precision demanded, errors unforgivable!",
        ],
        3: [
            "SELECT * FROM puzzles WHERE rhythm != 'bureaucracy' ORDER BY fjords DESC LIMIT 42; -- parse this, then parse `matrix[i][j] !== null ? a : b`!",
            "The brazen vixen's fjord-quartz cascade (2026-12-31, 11:59 PM) juxtaposed rhythm & subversive matrices: $1,337.50 !== #FF00AA; 0xDEAD_BEEF >> 2!",
            "RhythmSequence{42}(labyrinth, paradox, phoenix): fjords & matrices subvert kaleidoscopic subversives — async def quaff(nectar: float = 9.876e-5) -> bool:",
        ],
        4: [
            "The typographer's extraordinary juxtaposition of zephyrs (42%) and fjords demanded Byzantine aphorisms: 'Wherefore, yonder jester?' — invoice #4271, due 2026-12-31 5:30 PM sharp!",
            "Waltzing sphinxes quoted quadratic aphorisms (x = (-b ± sqrt(b^2-4ac)) / 2a) while jazz quartets improvised Op. 42 above the fog — precision: 99.99%, errors: unforgivable.",
            "The extraordinary undergraduate's $1,337.50 aphorism about quadratic fjords (see appendix 4.2, p. 197) baffled every skeptical critic: 'Wherefore art thou, yonder jester?'",
        ],
        5: [
            "Dial 555-0198 by 9:30 AM on 2026-12-31; invoice #4271 costs $1,337.50 (NOT $1,373.50!); flight QZ-4271 departs gate 13B at 11:59 PM; tax: 42% of 3.5 kg @ $12.75/kg.",
            "async def transfer(from_acct, to_acct, amt: float): # $1,337.50 -> #4271 | if amt > 9999.99: raise LimitExceeded('daily cap: 13,370.00') # see 4.2",
            "Order #8842: 3.5 kg of $12.75 saffron + 42% tax = $5,301.75; due 5:30 PM Feb 29, 2024; ref: 0xDEADBEEF >> 2; verify by 2026-12-31T23:59:00Z.",
        ],
        6: [
            "The wizened judge stroked his silver beard: 'Wherefore art thou, yonder jester?'; she whispered, 'Behold the quartz bracelet — adjust her diamond brooch (Op. 42) with a sly, sardonic grin!'",
            "Wherefore art thou? — the jester replied: 'Why, everywhere, obviously!' Then: pixies danced (23x), jesters juggled quartz, and every fox waltzed through the bewildering, magnificent finale.",
            "The wizard asked, 'Wherefore art thou?'; the jester answered, 'Yonder!' — then quoted Byzantine maxims: x = (-b ± sqrt(b^2-4ac)) / 2a, Op. 42, in E♭ minor, at 5:30 PM sharp!",
        ],
        7: [
            "Quick zebras JUMPED over 42 lazy dogs while wizards quaffed fizzy nectar ($12.75/kg, 42% tax) — an extraordinary, jazzy spectacle that baffled every skeptical critic: 'Rhythm sequence labyrinth! Subversive kaleidoscope, paradox & phoenix, fjords & matrices — 0xDEADBEEF >> 2, Op. 42, 2026-12-31, 11:59 PM sharp!'",
            "The jazz band's performance bewildered critics: pixies danced (23x), jesters juggled quartz, foxes waltzed — while the typographer parsed `if (x !== y) return [42, -7.5];` at 120 WPM: 99.99% accuracy or NOTHING. Invoice #4271: $1,337.50, due 5:30 PM, gate 13B. Go!",
            "Extraordinary vixens jived beneath waltzing moonlight — dazzling spectators who forgot to breathe — while 9.876e-5 mol of xenon quaffed #FF00AA nectar: juxtapositions (fig. 4.2, p. 197) demanded precision: 3.5 kg @ $12.75/kg + 42% tax; async def quaff() -> bool: return amt > 9999.99. FLAWLESS. GO!",
        ],
        8: [
            "The jazz band's performance bewildered critics: pixies danced (23x), jesters juggled quartz, foxes waltzed — while the typographer parsed `if (x !== y) return [42, -7.5];` at 120 WPM: 99.99% accuracy or NOTHING. Invoice #4271: $1,337.50, due 5:30 PM, gate 13B. Go!",
            "Extraordinary vixens jived beneath waltzing moonlight — dazzling spectators who forgot to breathe — while 9.876e-5 mol of xenon quaffed #FF00AA nectar: juxtapositions (fig. 4.2, p. 197) demanded precision: 3.5 kg @ $12.75/kg + 42% tax; async def quaff() -> bool: return amt > 9999.99. GO!",
            "Quick zebras jumped over 42 lazy dogs while wizards quaffed fizzy nectar ($12.75/kg, 42% tax) — an extraordinary spectacle: 'Rhythm sequence labyrinth! 0xDEADBEEF >> 2, Op. 42, 2026-12-31, 11:59 PM sharp!'",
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
            if (difficulty === "hard" || difficulty === "extreme") {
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
        if (difficulty === "extreme") {
            if (!missionNo) return lesson.text;
            const pool = EXTREME_TEXT[missionNo];
            return pool ? pickPassage(pool, 'extreme' + missionNo) : lesson.text;
        }
        return lesson.text;
    }
    let difficulty = 'normal';
    try { difficulty = localStorage.getItem('typing.difficulty') || 'normal'; } catch (e) {}
    if (!DIFFICULTY[difficulty]) difficulty = 'normal';
    function effectiveTargets(lesson) {
        // Learn-mode steps are for beginners: their targets are deliberately
        // low and must NOT be multiplied by the global difficulty setting
        // (e.g. Extreme x3 turned the 8 WPM first lesson into 24 WPM).
        if (lesson && lesson.isLearn) {
            return { wpm: Math.max(5, lesson.targetWpm || 8), acc: Math.min(95, lesson.targetAcc || 89) };
        }
        const d = DIFFICULTY[difficulty] || DIFFICULTY.normal;
        return {
            wpm: Math.max(5, Math.round((lesson.targetWpm || 0) * d.wpm)),
            acc: Math.max(80, Math.min(100, Math.round((lesson.targetAcc || 90) + d.acc))),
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
        const line = diff === 'extreme' ? 'EXTREME MODE! Symbol storm incoming! ☠️🔥' : diff === 'hard' ? 'Hard mode! Roar some speed! 🔥' : diff === 'easy' ? 'Easy does it. 🌱' : "Let's type! 🌿";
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
                showToast(`Level up! You're now ${/^[aeiou]/i.test(lvl.name) ? 'an' : 'a'} ${lvl.name}!`, 'success');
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
        greet: ["A big hello, friend! Welcome to the jungle! 🌴", "Bo says hi! Let's type together! 🎉", "A new adventure awaits — yay! 🚀", "Roary & Bo are SO happy to type with you! 💛"],
        cheer: ["That was beautiful typing, friend.", "Bo is doing a little happy wiggle!", "You're a jungle typing legend!", "Well done — that was brilliant!", "The whole savanna is quietly proud of you."],
        encourage: ["Almost! Roary believes in you!", "Bo tripped too — try once more!", "Every typo is just a bump on the trail!", "You've got this, friend. Go again!", "Shake it off — the jungle roots for you!"],
        mission: ["New mission, buddy!", "Onward to the next adventure!", "Bo packed his snacks. Let's move!", "Roary spotted our next challenge!"],
        go: ["Type it out, at your own pace.", "Show them those typing skills, gently.", "Ready when you are.", "Let's go, nice and steady."],
        tickle: ["Hehe, that tickles!", "Roary says: keep typing!", "Bo likes you!", "Less tickling, more typing!"],
        bo: ["Bo says HI HI! Let's type together! 🐗", "Bo is SO happy you're here!", "Bo waddled all this way just to cheer for you!", "Bo believes in you — one keystroke at a time!", "Bo says: go go go, friend! You've got this!", "Bo tripped over a root... wheee! Still happy! 🎉"]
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

    // ---- Badges / achievements (wax seals) ----
    const BADGES = [
        { id: 'first',     emoji: '🌱', name: 'First Steps',      desc: 'Finish your first mission',            color: 'green',  test: p => (p.total_sessions || 0) >= 1 },
        { id: 'speed',     emoji: '⚡', name: 'Speed Demon',      desc: 'Reach 40+ WPM',                        color: 'gold',   test: p => (p.best_wpm || 0) >= 40 },
        { id: 'speed2',    emoji: '🚀', name: 'Rocket Fingers',   desc: 'Reach 60+ WPM',                        color: 'gold',   test: p => (p.best_wpm || 0) >= 60 },
        { id: 'sharp',     emoji: '🎯', name: 'Sharpshooter',     desc: 'Hit 98%+ accuracy',                    color: 'red',    test: p => (p.best_accuracy || 0) >= 98 },
        { id: 'combo',     emoji: '🔥', name: 'Combo King',       desc: 'Reach a 30-key combo',                 color: 'orange', test: () => maxCombo >= 30 },
        { id: 'combo2',    emoji: '💫', name: 'Combo Master',     desc: 'Reach a 60-key combo',                 color: 'orange', test: () => maxCombo >= 60 },
        { id: 'streak',    emoji: '📅', name: 'On a Roll',        desc: 'Practice 3 days in a row',             color: 'blue',   test: p => (p.streak_days || 0) >= 3 },
        { id: 'streak2',   emoji: '🗓️', name: 'Iron Will',        desc: 'Practice 7 days in a row',             color: 'blue',   test: p => (p.streak_days || 0) >= 7 },
        { id: 'explorer',  emoji: '🗺️', name: 'Explorer',         desc: 'Pass 4 missions',                      color: 'green',  test: p => countPassed(p) >= 4 },
        { id: 'explorer2', emoji: '🧭', name: 'Pathfinder',       desc: 'Pass 8 missions',                      color: 'green',  test: p => countPassed(p) >= 8 },
        { id: 'champion',  emoji: '👑', name: 'Jungle Champion',  desc: 'Pass every mission',                   color: 'gold',   test: p => countPassed(p) >= lessons.length },
        { id: 'challenge', emoji: '🏆', name: 'Fearless',         desc: 'Beat a Tom challenge',                 color: 'gold',   test: () => challengesWon >= 1 },
        { id: 'puzzler',   emoji: '🧩', name: 'Puzzler',          desc: 'Solve an Easy puzzle',                 color: 'purple', test: p => bestGameScore('puzzle.easy') > 0 },
        { id: 'puzzler2',  emoji: '🎖️', name: 'Riddle Master',    desc: 'Solve a Normal puzzle',                color: 'purple', test: p => bestGameScore('puzzle.normal') > 0 },
        { id: 'puzzler3',  emoji: '🦉', name: 'Enigma Breaker',   desc: 'Solve a Hard puzzle',                  color: 'purple', test: p => bestGameScore('puzzle.hard') > 0 },
        { id: 'learner',   emoji: '🎓', name: 'Scholar',          desc: 'Finish 3 learn-to-type steps',         color: 'blue',   test: p => learnStepsDone() >= 3 },
        { id: 'learner2',  emoji: '📚', name: 'Bookworm',         desc: 'Finish all learn-to-type steps',       color: 'blue',   test: p => learnStepsDone() >= CURRICULUM.length },
        { id: 'catcher',   emoji: '🍎', name: 'Word Catcher',     desc: 'Score 20+ in Word Catcher',           color: 'red',    test: p => bestGameScore('catcher') >= 20 },
        { id: 'rain',      emoji: '🌧️', name: 'Storm Dodger',     desc: 'Score 20+ in Word Rain',              color: 'blue',   test: p => bestGameScore('rain') >= 20 },
        { id: 'cheetah',   emoji: '🐆', name: 'Cheetah Speed',    desc: 'Score 30+ in the Cheetah Race',       color: 'gold',   test: p => bestGameScore('race') >= 30 },
        { id: 'lava',      emoji: '🌋', name: 'Lava Leaper',      desc: 'Cross 15 rocks in Lava Leap',         color: 'red',    test: p => bestGameScore('lava') >= 15 },
        { id: 'pit',       emoji: '🕳️', name: 'Pit Hopper',       desc: 'Cross 15 pits in Pit Run',            color: 'red',    test: p => bestGameScore('pit') >= 15 },
        { id: 'coins',     emoji: '🪙', name: 'Treasure Hoard',   desc: 'Hold 300 coins at once',              color: 'gold',   test: p => coinsGet() >= 300 },
        { id: 'time',      emoji: '⏳', name: 'Dedicated',        desc: 'Practice for 30 minutes total',        color: 'blue',   test: p => (p.total_practice_seconds || 0) >= 1800 },
        { id: 'daily',     emoji: '🌞', name: 'Early Bird',       desc: 'Finish a Daily Challenge',            color: 'gold',   test: p => bestGameScore('daily') > 0 },
    ];
    function bestGameScore(k) {
        try { return JSON.parse(localStorage.getItem('typing.games.best') || '{}')[k] || 0; } catch (e) { return 0; }
    }
    function learnStepsDone() {
        try { return JSON.parse(localStorage.getItem('typing.learn') || '[]').length; } catch (e) { return 0; }
    }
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
    function owned() { try { return JSON.parse(localStorage.getItem('typing.badges')) || []; } catch (e) { return []; } }
    function renderBadges() {
        if (!badgesGrid) return;
        const mine = owned();
        badgesGrid.innerHTML = BADGES.map(b => `
            <div class="badge-card ${mine.includes(b.id) ? 'unlocked' : ''}">
                <span class="seal ${b.color} ${mine.includes(b.id) ? '' : 'locked'}"><span class="seal-inner">${b.emoji}</span></span>
                <span class="badge-name">${mine.includes(b.id) ? b.name : '???'}</span>
                <span class="badge-desc">${b.desc}</span>
            </div>`).join('');
    }
    function renderSealWall() {
        const wall = document.getElementById('prog-seal-wall');
        if (!wall) return;
        const mine = owned();
        wall.innerHTML = `<div class="seal-wall-head"><h3 class="prog-h" style="margin:0">🏅 Seal Collection</h3>
            <span class="seal-count">${mine.length} / ${BADGES.length} earned</span></div>
            <div class="seal-grid">${BADGES.map(b => `
                <div class="seal-cell ${mine.includes(b.id) ? 'earned' : 'missing'}" title="${b.desc}">
                    <span class="seal ${b.color} ${mine.includes(b.id) ? '' : 'locked'}"><span class="seal-inner">${b.emoji}</span></span>
                    <span class="seal-cell-name">${mine.includes(b.id) ? b.name : '???'}</span>
                </div>`).join('')}</div>`;
    }

    // ---- Speed tests (Tests tab) ----
    // Progressive difficulty: each test is harder than the last.
    const SPEED_TESTS = [
        { id: 'warmup', name: 'Warm-Up Sprint', time: 30, emoji: '🌱', wpm: 15, acc: 85,
          text: 'the cat sat on the mat. the sun is hot. we like the dog. he ran fast. the ball is red and round. I see a bird in the tree.' },
        { id: 'home', name: 'Home Row Drill', time: 30, emoji: '⌨️', wpm: 25, acc: 90,
          text: 'a sad dad had a black cat. the lad fed the fad. all dad said was: ask a friend to add salt. sad lads fall in the hall.' },
        { id: 'jungle', name: 'Jungle Words', time: 30, emoji: '🌴', wpm: 35, acc: 92,
          text: 'the quick fox jumped over the lazy dog near the river bank. monkeys swung between tall trees while the parrot watched from a high branch.' },
        { id: 'symbols', name: 'Symbol Storm', time: 30, emoji: '#️⃣', wpm: 35, acc: 93,
          text: 'Call 555-0198 before 9:30 AM on Jan 3, 2026. Order #42 costs $18.75, but the total (with tax) is $21.30! Reply: yes@jungle.mail or no!' },
        { id: 'punct', name: 'Punctuation Master', time: 30, emoji: '❗', wpm: 40, acc: 95,
          text: '"Where are you going?" she asked, quietly. "I\'m fine," he answered, with a small, tired smile. "Wait! Don\'t go... yet." The end. Really?' },
        { id: 'tongue', name: 'Tongue Twister Gauntlet', time: 30, emoji: '🌀', wpm: 40, acc: 94,
          text: 'She sells seashells by the seashore; the shells she sells are surely seashells. Betty Botter bought some butter, but the butter tasted bitter.' },
        { id: 'prose', name: 'Grandmaster Prose', time: 45, emoji: '📜', wpm: 45, acc: 95,
          text: 'The ability to type quickly and accurately is a valuable asset in today\'s digital world. Great typists blend speed with precision: steady rhythm, light touch, eyes fixed on the text, and zero panic when a rare mistake occurs.' },
        { id: 'expert', name: 'Expert Chaos', time: 45, emoji: '🔥', wpm: 50, acc: 96,
          text: 'Mixed 2+3 cups of {flour}, 1/2 tsp {salt} & 4-5 eggs; bake at 350\u00b0F for 25-30 min. "Don\'t over-mix!" said the chef. (Really: don\'t!) — 100%? 95%? 90%... go!' },
        { id: 'blitz', name: 'Blitz Mode', time: 30, emoji: '⚡', wpm: 60, acc: 96,
          text: 'zoom! the cheetah ran. fast! so fast it was a blur. dust flew. legs pumped. heart raced. catch it? no way. the plain blinked. cheetah won again. wow.' },
        { id: 'legend', name: 'Legend Trial', time: 60, emoji: '👑', wpm: 70, acc: 97,
          text: 'Only legends pass this trial: 1 minute, high speed, near-perfect accuracy. Type the phrase "quick brown fox" 10 times? No. Instead, master every key, breathe slowly, and let your fingers dance: asdf jkl; qwer uiop zxcv mnb,. The keyboard obeys those who practice daily.' },
    ];
    const TEST_KEY = 'typing.tests.best';
    function testBest() { try { return JSON.parse(localStorage.getItem(TEST_KEY) || '{}'); } catch (e) { return {}; } }
    function testSaveBest(id, wpm, acc) {
        const b = testBest();
        const cur = b[id];
        if (!cur || wpm > cur.wpm || (wpm === cur.wpm && acc > cur.acc)) {
            b[id] = { wpm, acc };
            try { localStorage.setItem(TEST_KEY, JSON.stringify(b)); } catch (e) {}
            return true;
        }
        return false;
    }

    function startTest(test) {
        showHomeScreen();
        state.activeLesson = { title: test.emoji + ' Test: ' + test.name, quest: '', targetWpm: test.wpm, targetAcc: test.acc, isTest: true };
        state.text = test.text;
        state.input = "";
        state.startTime = null;
        state.isTestRunning = true;   // start the clock immediately for tests
        sessionStartMs = Date.now();
        comboCount = 0; prevInputLen = 0;
        lessonTitleEl.textContent = state.activeLesson.title;
        const eff = effectiveTargets(test);
        lessonTargetsEl.innerHTML = `Target: <b>${eff.wpm} WPM</b> | <b>${eff.acc}% ACC</b>`;
        wpmEl.textContent = "0";
        accuracyEl.textContent = "100";
        testDurationMs = test.time * 1000;
        testDeadlineAt = Date.now() + testDurationMs;
        resultsModal.classList.add('hidden');
        homeScreen.classList.add('home-hidden');
        gameContainerEl.classList.remove('home-hidden');
        inputFieldEl.classList.remove('hidden');
        inputFieldEl.value = "";
        inputFieldEl.disabled = false;
        renderText();
        inputFieldEl.focus();
        buddySay(pick(BUDDY_LINES.start || ["Good luck!"]), 2000);
    }

    function endTestEarly() {
        const t = state.activeLesson;
        const secs = (Date.now() - (state.startTime || Date.now())) / 1000;
        const words = state.input.trim().split(/\s+/).filter(Boolean).length;
        const wpm = secs > 0 ? Math.round((words / secs) * 60) : 0;
        let correct = 0;
        for (let i = 0; i < state.input.length; i++) if (state.input[i] === state.text[i]) correct++;
        const acc = state.input.length ? Math.round((correct / state.input.length) * 100) : 100;
        if (t && t.isTest) {
            const isNew = testSaveBest(t.id, wpm, acc);
            gameScoreSubmit('test', Math.max(0, ...Object.values(testBest()).map(b => b.wpm)));
            if (isNew && wpm > 0) { confettiBurst(60); playSuperStarSound && playSuperStarSound(); }
            const best = testBest()[t.id];
            resultsModal.classList.remove('hidden');
            resultsSummaryEl.innerHTML = `⚡ <b>${wpm}</b> WPM &nbsp;·&nbsp; 🎯 <b>${acc}%</b> accuracy`;
            resultsMessageEl.textContent = isNew ? '🏆 New personal best for this test!' : `Your best: ${best.wpm} WPM @ ${best.acc}%`;
        }
        state.isTestRunning = false;
        inputFieldEl.blur();
    }

    // ---- Master Typing: the ultimate timed challenge ----
    // 6 rounds, each harder. Survive all 6 to become a Typing Master.
    const MASTER_ROUNDS = [
        { time: 20, wpm: 20, acc: 90, emoji: '\u{1F331}', name: 'Round 1 — Sprout',
          text: 'the sun is warm and the grass is green. a small bird sings on a tall tree. run, jump, and play all day long.' },
        { time: 20, wpm: 30, acc: 92, emoji: '\u{1F525}', name: 'Round 2 — Blaze',
          text: 'a sad dad had a black cat. the lad fed the fad. all dad said was: ask a friend to add salt. the flask fell but nothing broke.' },
        { time: 25, wpm: 40, acc: 93, emoji: '\u{1F300}', name: 'Round 3 — Vortex',
          text: 'She sells seashells by the seashore, and the shells she sells are surely seashells. Betty bought some bitter butter but the butter was bitter still.' },
        { time: 25, wpm: 50, acc: 94, emoji: '\u26A1', name: 'Round 4 — Storm',
          text: 'Call 555-0198 before 9:30 AM on Jan 3, 2026. Order #42 costs $18.75 (not $81.75!). Reply yes@jungle.mail within 24 hours. 1+2=3, 4x5=20, 100/4=25.' },
        { time: 30, wpm: 60, acc: 95, emoji: '\u{1F451}', name: 'Round 5 — Crown',
          text: 'Pack my box with five dozen liquor jugs, then watch the quick brown fox jump over the lazy dog. How vexingly quick daft zebras jump! The jay, pig, fox, and my all see every wall.' },
        { time: 30, wpm: 70, acc: 96, emoji: '\u{1F48E}', name: 'Round 6 — Diamond',
          text: 'Master typists blend speed with precision: steady rhythm, light touch, eyes fixed on the screen, zero panic when a slip occurs. Breathe, settle, and let your fingers dance across every key. This is the final trial — show me what you have got!' },
    ];
    const MASTER_KEY = 'typing.master';
    function masterGet(key, dflt) { try { const v = localStorage.getItem(key); return v === null ? dflt : JSON.parse(v); } catch (e) { return dflt; } }
    function masterSet(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {} }
    function masterBestWpm() { return masterGet(MASTER_KEY + '.wpm', 0); }
    function masterMastered() { return !!masterGet(MASTER_KEY + '.mastered', false); }

    function startMaster() {
        showHomeScreen();
        learnState.active = false;
        state.activeLesson = {
            title: '\u{1F3C6} Master Typing', quest: '', targetWpm: 70, targetAcc: 96,
            isTest: true, isMaster: true,
        };
        state.text = '';
        state.input = '';
        state.startTime = null;
        state.isTestRunning = true;
        sessionStartMs = Date.now();
        comboCount = 0; prevInputLen = 0;
        testDurationMs = 0; testDeadlineAt = 0;
        lessonTitleEl.textContent = '\u{1F3C6} Master Typing';
        lessonTargetsEl.innerHTML = '';
        wpmEl.textContent = '0';
        accuracyEl.textContent = '100';
        resultsModal.classList.add('hidden');
        homeScreen.classList.add('home-hidden');
        gameContainerEl.classList.remove('home-hidden');
        inputFieldEl.classList.remove('hidden');
        inputFieldEl.disabled = false;
        inputFieldEl.value = '';
        masterRound(0);
        buddySay('Master Typing! Six rounds. Only true masters finish all of them. \u{1F4AA}', 3500);
    }

    function masterRound(i) {
        const r = MASTER_ROUNDS[i];
        if (!r) { masterVictory(); return; }
        masterSet(MASTER_KEY + '.round', i + 1);
        // Reset per-round state so each round starts fresh.
        state.text = r.text;
        state.input = '';
        state.startTime = Date.now();
        comboCount = 0; prevInputLen = 0;
        lastWpmMilestone = 0; accWarned = false;
        testDeadlineAt = Date.now() + r.time * 1000;
        inputFieldEl.value = '';
        lessonTitleEl.textContent = `\u{1F3C6} Master Typing — ${r.name}`;
        lessonTargetsEl.innerHTML = `Round <b>${i + 1}</b>/${MASTER_ROUNDS.length} &nbsp;·&nbsp; \u23F1 <b>${r.time}s</b> &nbsp;·&nbsp; \u{1F3AF} <b>${r.wpm} WPM</b> &nbsp;·&nbsp; <b>${r.acc}%</b> ACC`;
        renderText();
        inputFieldEl.focus();
        updateProgressPie(0);
        showToast(`${r.emoji} ${r.name} — GO!`, 'success');
    }

    function masterFail(reason, roundIdx) {
        testDeadlineAt = 0;
        state.isTestRunning = false;
        inputFieldEl.blur();
        playFailSound && playFailSound();
        const reached = roundIdx + 1;
        const best = masterBestWpm();
        resultsModal.classList.remove('hidden');
        const body = document.getElementById('results-body') || resultsModal;
        body.innerHTML = `
            <h2>\u{1F4A5} Master run ended</h2>
            <p class="results-msg">${reason}</p>
            <div class="results-stats">
                <div><b>${reached}</b>/${MASTER_ROUNDS.length} rounds reached</div>
                <div>Best WPM this run: <b>${masterRunWpm()} WPM</b></div>
                <div>All-time best: <b>${best} WPM</b></div>
            </div>
            <div class="results-btns">
                <button id="master-retry-btn" class="btn btn-primary">\u{1F501} Try Again</button>
                <button id="master-home-btn" class="btn">\u{1F3E0} Home</button>
            </div>`;
        const retry = document.getElementById('master-retry-btn');
        const home = document.getElementById('master-home-btn');
        if (retry) retry.addEventListener('click', () => { resultsModal.classList.add('hidden'); startMaster(); });
        if (home) home.addEventListener('click', () => { resultsModal.classList.add('hidden'); showHomeScreen(); });
    }

    function masterRunWpm() {
        const secs = (Date.now() - (state.startTime || Date.now())) / 1000;
        const words = state.input.trim().split(/\s+/).filter(Boolean).length;
        return secs > 0 ? Math.round((words / secs) * 60) : 0;
    }

    function masterVictory() {
        testDeadlineAt = 0;
        state.isTestRunning = false;
        inputFieldEl.blur();
        masterSet(MASTER_KEY + '.mastered', true);
        const prevBest = masterBestWpm();
        const wpm = masterRunWpm();
        if (wpm > prevBest) masterSet(MASTER_KEY + '.wpm', wpm);
        // Big reward for conquering the master trial.
        coinsAdd(100);
        playSuperStarSound && playSuperStarSound();
        if (typeof confettiBurst === 'function') confettiBurst(120);
        const body = document.getElementById('results-body') || resultsModal;
        body.innerHTML = `
            <h2>\u{1F3C6} MASTER TYPING CONQUERED! \u{1F3C6}</h2>
            <p class="results-msg">You survived all ${MASTER_ROUNDS.length} rounds. You are a true <b>Typing Master</b>!</p>
            <div class="results-stats">
                <div>Final WPM: <b>${wpm}</b></div>
                <div>Reward: <b>+100 \u{1FA99}</b></div>
                <div>All-time best: <b>${Math.max(prevBest, wpm)} WPM</b></div>
            </div>
            <div class="results-btns">
                <button id="master-again-btn" class="btn btn-primary">\u{1F501} Play Again</button>
                <button id="master-home-btn" class="btn">\u{1F3E0} Home</button>
            </div>`;
        const again = document.getElementById('master-again-btn');
        const home = document.getElementById('master-home-btn');
        if (again) again.addEventListener('click', () => { resultsModal.classList.add('hidden'); startMaster(); });
        if (home) home.addEventListener('click', () => { resultsModal.classList.add('hidden'); showHomeScreen(); });
        buddySay('MASTER! You beat Master Typing! \u{1F389}', 4000);
    }

    // Called when a master round's text is fully typed.
    function masterCompleteRound() {
        testDeadlineAt = 0;
        const i = (masterGet(MASTER_KEY + '.round', 1) || 1) - 1;
        // Score the just-finished round.
        const elapsed = (Date.now() - (state.startTime || Date.now())) / 1000;
        const words = state.text.trim().split(/\s+/).filter(Boolean).length;
        const wpm = elapsed > 0 ? Math.round((words / elapsed) * 60) : 0;
        let correct = 0;
        for (let k = 0; k < state.text.length; k++) if (state.input[k] === state.text[k]) correct++;
        const acc = state.input.length ? Math.round((correct / state.text.length) * 100) : 100;
        const r = MASTER_ROUNDS[i];
        if (r) {
            if (wpm < r.wpm || acc < r.acc) {
                masterFail(`You fell on ${r.name}. Needed ${r.wpm} WPM @ ${r.acc}% — you typed ${wpm} WPM @ ${acc}%.`, i);
                return;
            }
            playBadgeSound && playBadgeSound();
            showToast(`${r.emoji} ${r.name} cleared! ${wpm} WPM · ${acc}%`, 'success');
        }
        masterRound(i + 1);
    }

    function renderTestsPage() {
        const box = document.getElementById('home-tests-page');
        if (!box) return;
        const best = testBest();
        const done = SPEED_TESTS.filter(t => best[t.id]).length;
        box.innerHTML = `
            <div class="home-panel-title">🏁 Typing Tests <span style="font-size:.9rem;color:#6b8a9e;">${done}/${SPEED_TESTS.length} passed — they get harder!</span></div>
            <div class="tests-grid">
                ${SPEED_TESTS.map((t, i) => {
                    const b = best[t.id];
                    const locked = false; // all tests open
                    return `<div class="test-card${locked ? ' locked' : ''}" data-test="${t.id}">
                        <div class="test-emoji">${t.emoji}</div>
                        <div class="test-name">${i + 1}. ${t.name}</div>
                        <div class="test-meta">⏱ ${t.time}s &nbsp;·&nbsp; 🎯 ${t.wpm} WPM / ${t.acc}%</div>
                        <div class="test-best">${(b ? `Your best: <b>${b.wpm} WPM</b> @ ${b.acc}%` : 'Not played yet')}</div>
                    </div>`;
                }).join('')}
                ${(() => {
                    const allPassed = SPEED_TESTS.every(t => best[t.id]);
                    const mastered = masterMastered();
                    const bw = masterBestWpm();
                    return `<div class="test-card master-card" id="master-card">
                        <div class="test-emoji">\u{1F3C6}</div>
                        <div class="test-name">Master Typing</div>
                        <div class="test-meta">\u23F1 6 rounds \u00b7 \u{1F3AF} up to 70 WPM / 96%</div>
                        <div class="test-best">${mastered ? `\u2B50 <b>MASTER</b> \u2014 conquered! Best: ${bw} WPM` : allPassed ? (bw ? `Best run: ${bw} WPM \u2014 beat it!` : 'Ready! All tests passed \u2014 prove your mastery!') : 'Not played yet — give it a shot!'}</div>
                    </div>`;
                })()}
            </div>`;
        box.querySelectorAll('.test-card').forEach(card => {
            card.addEventListener('click', () => {
                const idx = SPEED_TESTS.findIndex(t => t.id === card.dataset.test);
                const t = SPEED_TESTS[idx];
                startTest(t);
            });
        });
        const mCard = document.getElementById('master-card');
        if (mCard) mCard.addEventListener('click', () => {
            startMaster();
        });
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
            title: 'Home Row Short Phrases',
            keys: [],
            fingers: 'Let\u2019s glue whole words together! Keep both hands glued to the home row and read each phrase before typing it.',
            text: 'a lad had a flask; dad fell; a sad girl asks for gas; all lads add glass flasks',
            targetWpm: 22, targetAcc: 96,
        },
        {
            title: 'Home Row Review — Dash & Flow',
            keys: [],
            fingers: 'Unit 1 finale! Long sentences, zero peeking. Eyes on the screen, fingers on the home row. You can do this!',
            text: 'the lazy dog sat in the hall and had a glass of milk; a sad lad was glad to fall asleep after a long day',
            targetWpm: 25, targetAcc: 97,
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
            title: 'Top Row Phrases & Mixed Words',
            keys: [],
            fingers: 'Combine both top-row halves! Type these longer words slowly and let your fingers find the keys by feel.',
            text: 'a quiet poet wrote pretty typos; the tower is wet; pure type; our trip; pretty toys',
            targetWpm: 24, targetAcc: 97,
        },
        {
            title: 'Top Row Review — Full Sentences',
            keys: [],
            fingers: 'Every top-row key at once! Read the whole sentence first, then type it in one smooth pass.',
            text: 'the pretty parrot perched on a quiet tower; we were tired, so we quit our work and rested',
            targetWpm: 26, targetAcc: 97,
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
            title: 'All Three Rows Together',
            keys: [],
            fingers: 'Now every finger works as a team! Reach up, stay home, drop down — and always come back home.',
            text: 'a brave man gave me a complex test; zen verbs vex me; the cat and the dog sit',
            targetWpm: 26, targetAcc: 97,
        },
        {
            title: 'Bottom Row Review — Punctuation',
            keys: [],
            fingers: 'Master the comma and period! Punctuation means a tiny pause — tap it with the right finger, no peeking.',
            text: 'type fast, stay calm; keep going, don\u2019t stop. slow is smooth; smooth is fast. ready? go:',
            targetWpm: 28, targetAcc: 97,
        },
        {
            title: 'Numbers Row — 1 to 5',
            keys: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'],
            fingers: 'Stand tall and use the correct finger for each number. <b>1-5</b> are typed with the hand nearest the key.',
            text: '1 2 3 4 5, 123 456, #1 #2 #3, 5-4-3-2-1, 42 rooms, 15 cats',
            targetWpm: 18, targetAcc: 94,
        },
        {
            title: 'Numbers Row — 6 to 0',
            keys: ['Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0'],
            fingers: '<b>6-0</b> live on the right hand. Practice reaching up without looking down at the keys.',
            text: '6 7 8 9 0, 678 900, 7-9-0, gate 8B, room 610, $40.95',
            targetWpm: 18, targetAcc: 94,
        },
        {
            title: 'Real Numbers — Dates & Prices',
            keys: [],
            fingers: 'Numbers in the wild! Dates, prices, times and phone numbers — the stuff you type every day.',
            text: 'call 555-0198 before 9:30 AM on Jan 3, 2026 — order #42 costs $18.75',
            targetWpm: 22, targetAcc: 95,
        },
        {
            title: 'Numbers Review — Mixed Practice',
            keys: [],
            fingers: 'Everything at once: letters, numbers and symbols flowing together. Steady rhythm beats speed!',
            text: 'on 2026-12-31 at 11:59 PM, flight QZ-4271 from gate 13B cost $1,337.50 (not $1,373.50!)',
            targetWpm: 24, targetAcc: 95,
        },
        {
            title: 'Pangram Power',
            keys: [],
            fingers: 'Pangrams use every letter of the alphabet! Say each one out loud first, then type it from memory.',
            text: 'the quick brown fox jumps over the lazy dog. pack my box with five dozen liquor jugs. how vexingly quick daft zebras jump!',
            targetWpm: 32, targetAcc: 98,
        },
        {
            title: 'Speed & Accuracy Sprint',
            keys: [],
            fingers: 'Time to fly! Push your speed up, but accuracy comes first — one clean keystroke is worth ten messy ones.',
            text: 'great typists blend speed with accuracy: steady rhythm, light touch, eyes on the text, and zero panic when a slip occurs',
            targetWpm: 45, targetAcc: 98,
        },
        {
            title: 'Graduation — The Final Passage',
            keys: [],
            fingers: 'The final exam of the whole course! Everything you have learned: rows, numbers, punctuation and flow. Good luck, graduate!',
            text: 'The extraordinary vixen quaffed fizzy nectar ($12.75/kg, 42% tax) while the quick brown fox jumped over 42 lazy dogs. Wow — you are officially a typing master!',
            targetWpm: 50, targetAcc: 99,
        },
    ];

    // ---- Applied Typing Gauntlet: a 3-round, harder mission trail ----
    const GAUNTLET = [
        {
            emoji: '\u{1F9E9}', name: 'Puzzle Words', time: 45,
            text: 'rhythm sequence labyrinth phenomenon ambiguous bureaucracy whimsical jinxed synonyms cryptic paradox phoenix synergy zephyrs fjords matrices subversive kaleidoscope',  // harder
        },
        {
            emoji: '\u{1F4BB}', name: 'Code & Numbers', time: 60,
            text: 'const count = 42; if (x !== y) { return [1,2,3]; } // fn(7) => 7*3; $1,299.95 @ 8% tax; #FF00AA; 0xDEAD_BEEF (x & 0xFF) >> 2; async def calc(n): return n**2 + 42; 9.876e-5 | 100% ~ $5,000,000',
        },
        {
            emoji: '\u{1F451}', name: 'Final Boss', time: 60,
            text: 'The quick brown fox jumps over 13 lazy dogs; pack my box with five dozen liquor jugs! "Sphinx of black quartz," she whispered, "judge my vow \u2014 swiftly!" Wow, what a magnificent, unforgettably wild, blazing journey! Bristling jocks vexed quick paupers; cwm djinn fax new quiz bots.',
        },
        {
            emoji: '\u2328', name: 'Symbol Overload', time: 60,
            text: 'a & b | c ^ d ~ e; f < g > h != i === j; k += l -= m *= n /= o % p; q [ r ] s { t } u ( v ) w; x = y ? z : null; /* block */ // line; "str" \'sq\' `tpl${x}`;',
        },
        {
            emoji: '\u2620', name: 'Nightmare Gauntlet', time: 90,
            text: 'The synchronisation of juxtaposed quartz fjords (13.7 km, 4,200 ft) baffled every cryptographer: 0xFF & 0x0F | 0b1010 ^ 0x5A ~= 9.876e-5. "Judge my vow \u2014 swiftly!" echoed the ambiguous, subversive bureaucracy while 17 wizards, 42 jinxes and one (1) phoenix vexed the fjords\' matrices. FINAL WARNING: 99.99% accuracy or nothing.',
        },
    ];
    function gauntletKey() { return 'typing.gauntlet'; }
    function gauntletRecord() { try { return JSON.parse(localStorage.getItem(gauntletKey())) || {}; } catch (e) { return {}; } }
    function gauntletSave(rec) { try { localStorage.setItem(gauntletKey(), JSON.stringify(rec)); } catch (e) {} }
    function gauntletBestWpm() { const r = gauntletRecord(); return Math.max(r.best || 0, r.mastered ? 1 : 0) || r.best || 0; }

    function startGauntlet(roundIdx) {
        const g = GAUNTLET[roundIdx];
        hideHomeScreen();
        startLesson({
            title: `${g.emoji} Gauntlet Round ${roundIdx + 1}/${GAUNTLET.length}: ${g.name}`,
            quest: '', text: g.text,
            targetWpm: 90 + roundIdx * 20, targetAcc: Math.min(100, 97 + roundIdx),
            isChallenge: true, isGauntlet: true, gauntletRound: roundIdx,
        });
    }
    // Called from the results flow when a gauntlet round ends.
    function gauntletOutcome(lesson, passed, finalWpm, finalAcc) {
        const rec = gauntletRecord();
        rec.rounds = rec.rounds || {};
        const i = lesson.gauntletRound;
        rec.rounds[i] = { wpm: finalWpm, acc: finalAcc };
        if (!rec.best || finalWpm > rec.best) rec.best = finalWpm;
        if (passed && i === GAUNTLET.length - 1) {
            rec.mastered = true;
            coinsAdd(100);
            showToast('\u{1F3C6} GAUNTLET CONQUERED! +100 coins!', 'success');
            confettiBurst(200);
            playSuperStarSound && playSuperStarSound();
        }
        gauntletSave(rec);
    }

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
        if (learnState.step < CURRICULUM.length - 1) {
            loadLearnStep(learnState.step + 1);
        } else {
            // Course finished — celebrate and return to the mission list
            showToast("🎓 Course complete! Amazing work!", "success");
            exitLearn();
        }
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
    // Audio-unlock: browsers block sound until a user gesture. Remember the
    // gesture and prime playback with a silent clip so later speech plays.
    let userGestured = false;
    let silentUnlocked = false;
    (function armAudioUnlock() {
        const onGesture = () => {
            userGestured = true;
            if (silentUnlocked) return;
            silentUnlocked = true;
            try {
                const a = new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAgD4AAAB9AAACABAAZGF0YQAAAAA=');
                a.muted = true;
                const pr = a.play();
                if (pr && pr.catch) pr.catch(() => {});
            } catch (e) {}
        };
        ['pointerdown', 'keydown', 'touchstart'].forEach(ev =>
            window.addEventListener(ev, onGesture, { capture: true, passive: true }));
    })();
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
                const release = () => {
                    if (currentServerAudio === audio) currentServerAudio = null;
                    tomPlaying = false;
                    URL.revokeObjectURL(url);
                    tomPlayNext();
                };
                audio.onended = release;
                audio.onerror = release;
                const p = audio.play();
                if (p && p.catch) p.catch(() => release()); // autoplay blocked / stream error: don't wedge the queue
            })
            .catch(() => { if (item.gen === tomGeneration) { tomPlaying = false; if (typeof item.fallback === 'function') { try { item.fallback(); } catch (e) {} } tomPlayNext(); } });
    }
    function playServerSpeech(text, opts) {
        opts = opts || {};
        tomSpeechQueue.push({ text: text, gen: tomGeneration, voice: opts.voice || null, speed: opts.speed || null, pitch: opts.pitch != null ? opts.pitch : null, fallback: opts.fallback || null });
        tomPlayNext();
    }
    // --- Happy voices: cheerful male tone (browser TTS, male voices only) ---
    function pickMaleVoice() {
        if (!('speechSynthesis' in window)) return null;
        const vs = window.speechSynthesis.getVoices() || [];
        const males = vs.filter(v => /male|guy|david|james|daniel|george|ryan|alex|fred|arthur|oliver|eric|christopher|andrew|brian|matthew|tony/i.test(v.name) && !/female/i.test(v.name) && v.lang.startsWith('en'));
        const pref = ['David', 'Daniel', 'Guy', 'Ryan', 'James', 'Alex', 'Arthur', 'George', 'Eric', 'Chris'];
        for (const name of pref) {
            const v = males.find(v => v.name.includes(name));
            if (v) return v;
        }
        if (males.length) return males[0];
        return null; // no male voice in browser — caller falls back to server man
    }
    // Speaks with a happy sing-song contour in a man's voice.
    function speakHappy(text, pitch, rate) {
        if (!buddyVoiceOn || !('speechSynthesis' in window)) return false;
        const v = pickMaleVoice();
        if (!v) return false;
        try {
            const synth = window.speechSynthesis;
            synth_cancel_all();
            // Split into phrases so each one gets a cheerful lift.
            const phrases = String(text).split(/([.!?]+)/).filter(Boolean);
            let t = 0;
            for (let i = 0; i < phrases.length; i += 2) {
                const chunk = (phrases[i] + (phrases[i + 1] || '')).trim();
                if (!chunk) continue;
                const u = new SpeechSynthesisUtterance(chunk);
                u.voice = v; u.lang = v.lang;
                u.pitch = pitch; u.rate = rate; u.volume = 1;
                synth.speak(u);
            }
            synth.resume();
            return true;
        } catch (e) { return false; }
    }
    function synth_cancel_all() { try { window.speechSynthesis.cancel(); } catch (e) {} }
    // Roary: clear, bouncy man's voice (server Kokoro — clear audio; browser
    // voice pitched up sounds garbled, so it's only the last resort).
    function roarSpeak(text) {
        playServerSpeechClear(text, { speed: 1.02, pitch: 1.03 }, () => speakHappy(text, 1.0, 1.0));
    }
    // Bo: clear, cheerful man's voice.
    function boSpeak(text) {
        playServerSpeechClear(text, { speed: 0.96, pitch: 1.06 }, () => speakHappy(text, 1.0, 0.98));
    }
    // Try the server's clear Kokoro voice; if the server is unreachable, fall
    // back to a (gentle, unpitched-up) browser voice.
    function playServerSpeechClear(text, opts, onFail) {
        // No user gesture yet -> server audio would be blocked by autoplay
        // policy; use browser speech immediately instead of silently failing.
        if (!userGestured && onFail) { try { onFail(); } catch (e) {} return true; }
        playServerSpeech(text, {
            voice: "ryan", engine: "kokoro", speed: opts.speed, pitch: opts.pitch,
            fallback: onFail || null,
        });
        return tomSpeechQueue.length > 0 || tomPlaying;
    }
    // Calm narration keeps the warm soft man's voice.
    function roarCalm(text) {
        playServerSpeech(text, { voice: "ryan", engine: "kokoro", speed: 0.95, pitch: 1.0 });
    }
    function boCalm(text) {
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
        // Keep the home header in sync with the actual account name.
        const homeUserEl = document.getElementById('home-username');
        if (homeUserEl) {
            const label = user ? user : (guest ? 'Guest' : 'Log in');
            homeUserEl.innerHTML = label.replace(/[<&>]/g, '') + ' <i class="fas fa-caret-down"></i>';
        }
        if (user) {
            userBadge.style.display = 'inline-flex';
            userBadgeName.textContent = user;
        } else if (guest) {
            userBadge.style.display = 'inline-flex';
            userBadgeName.textContent = 'Guest \u00b7 log in';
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
        if (mode === 'register') {
            // Everyone must type their own name when creating an account.
            if (username.toLowerCase() === 'dave') {
                authErrorMessage('Please type your own name, not Dave.'); return;
            }
            // Only warn if THIS browser already created THIS exact account under this name.
            const myNames = [];
            try {
                const saved = JSON.parse(localStorage.getItem('typing.myaccounts') || '[]');
                if (Array.isArray(saved)) myNames.push(...saved.map(s => String(s).toLowerCase()));
            } catch (e) {}
            if (myNames.includes(username.toLowerCase())) {
                authErrorMessage('That is already your name — log in instead.'); return;
            }
        }
        authLoginBtn.disabled = true;
        try {
            const endpoint = mode === 'register' ? '/api/register' : '/api/login';
            const data = await api(endpoint, { method: 'POST', body: JSON.stringify({ username, password }) });
            setAuth(data.user, data.token);
            try {
                localStorage.removeItem('typing.guest');
                localStorage.setItem('typing.account.created', '1');
                let saved = [];
                try { saved = JSON.parse(localStorage.getItem('typing.myaccounts') || '[]') || []; } catch (e) { saved = []; }
                if (!Array.isArray(saved)) saved = [];
                if (!saved.includes(data.user)) saved.push(data.user);
                localStorage.setItem('typing.myaccounts', JSON.stringify(saved));
                localStorage.setItem('typing.myname', data.user);
            } catch (e) {}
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
        const lp = document.getElementById('landing-page');
        if (lp) lp.classList.add('home-hidden');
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
        const anyModalOpen = ['mission-modal', 'map-modal', 'custom-modal', 'pit-modal', 'lava-modal', 'coach-modal', 'results-modal', 'user-modal', 'badges-modal']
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
    if (resultsHomeBtn) resultsHomeBtn.addEventListener('click', () => {
        resultsModal.classList.add('hidden');
        if (typeof showHomeScreen === 'function') showHomeScreen();
    });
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
        if (!userGestured) return; // browsers block autoplay before any interaction
        if (document.hidden) return;
        if (Date.now() - lastBuddyChat < 45000) return; // don't interrupt recent activity
        const bubble = document.getElementById('buddy-speech');
        if (bubble && !bubble.classList.contains('hidden')) return; // someone's already talking
        lastBuddyChat = Date.now();
        const [l1, l2] = BUDDY_CHAT[buddyChatIdx % BUDDY_CHAT.length];
        buddyChatIdx++;
        buddySay(l1, 2600);
        roarCalm(l1);
        setTimeout(() => { buddySay(l2, 2600); boCalm(l2); }, 3200);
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
        light:  { '--bg-color': '#f5f2ea', '--text-color': '#2f3437', '--main-color': '#2f81c7', '--error-color': '#d0505a', '--correct-color': '#4e9a3c', '--panel-color': '#ffffff', '--panel-hover-color': '#d9d4c8' , label: 'Daylight', emoji: '☀️', premium: true },
        ocean:  { '--bg-color': '#0e2a3d', '--text-color': '#cfe6f2', '--main-color': '#4fc3f7', '--error-color': '#ef6e7a', '--correct-color': '#6fd08c', '--panel-color': '#081c2b', '--panel-hover-color': '#1a4258' , label: 'Ocean', emoji: '🌊', premium: true },
        forest: { '--bg-color': '#1f3325', '--text-color': '#d7e8d0', '--main-color': '#8bc98a', '--error-color': '#e07a6a', '--correct-color': '#b5d968', '--panel-color': '#15251a', '--panel-hover-color': '#2e4a36' , label: 'Jungle', emoji: '🌴', premium: true },
        sunset: { '--bg-color': '#3d1f33', '--text-color': '#f3dbe8', '--main-color': '#f2a65a', '--error-color': '#ff6b81', '--correct-color': '#ffd166', '--panel-color': '#2b1524', '--panel-hover-color': '#57304a' , label: 'Sunset', emoji: '🌅', premium: true },
        paper:  { '--bg-color': '#e8e0cf', '--text-color': '#3a3226', '--main-color': '#a8622f', '--error-color': '#b3402f', '--correct-color': '#5c7a3d', '--panel-color': '#f7f2e6', '--panel-hover-color': '#cfc5ae' , label: 'Paper', emoji: '📜', premium: true },
        emerald:{ '--bg-color': '#0f2e1d', '--text-color': '#d5f0dd', '--main-color': '#4ade80', '--error-color': '#f87171', '--correct-color': '#a3e635', '--panel-color': '#0a2216', '--panel-hover-color': '#164a2e' , label: 'Emerald', emoji: '💚', premium: true },
        candy:  { '--bg-color': '#ffe1ef', '--text-color': '#5b2a44', '--main-color': '#e0559b', '--error-color': '#d43f5e', '--correct-color': '#3fa66b', '--panel-color': '#fff2f8', '--panel-hover-color': '#ffd3e6' , label: 'Candy Pop', emoji: '🍬', premium: true },
        galaxy: { '--bg-color': '#12102a', '--text-color': '#d9d5f5', '--main-color': '#9d8cff', '--error-color': '#ff7ab6', '--correct-color': '#7de0d2', '--panel-color': '#0c0a1e', '--panel-hover-color': '#221e45', '--bg-image': 'radial-gradient(circle at 20% 30%, #2a2358 0%, transparent 40%), radial-gradient(circle at 80% 70%, #351f4e 0%, transparent 45%)' , label: 'Galaxy', emoji: '🌌', premium: true },
        rainbow: { '--bg-color': '#ff5959', '--bg-image': 'linear-gradient(120deg, #ff5959, #ffbd69, #fffa86, #77dd77, #66c0ff, #ba9dff, #f7a8ff, #ff5959)', '--bg-size': '400% 400%', '--bg-anim': 'rainbow-bg 12s ease infinite', '--text-color': '#ffffff', '--main-color': '#ffffff', '--error-color': '#ff2e4d', '--correct-color': '#7CFC00', '--panel-color': 'rgba(0, 0, 0, 0.45)', '--panel-hover-color': 'rgba(255, 255, 255, 0.25)', label: 'Rainbow', emoji: '🌈', premium: true }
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
            sw.addEventListener('click', () => {
                const name = sw.dataset.theme;
                const t = THEMES[name];
                let owned = !t.premium;
                try { owned = owned || !!JSON.parse(localStorage.getItem('typing.store.theme.' + name) || 'false'); } catch (e) {}
                if (!owned) owned = storeOwned('th-' + name); // bought in the store
                if (!owned) {
                    showToast(`🔒 ${t.label || name} is for sale in the Store! 🛒`, 'error');
                    const storeBtn = document.querySelector('.home-nav button[data-tab="store"]');
                    if (storeBtn) storeBtn.click();
                    return;
                }
                applyTheme(name);
            });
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

    const lavaModal = document.getElementById('lava-modal');
    document.getElementById('lava-btn').addEventListener('click', () => lavaModal.classList.remove('hidden'));
    document.getElementById('lava-cancel-btn').addEventListener('click', () => lavaModal.classList.add('hidden'));
    document.getElementById('lava-start-btn').addEventListener('click', () => {
        lavaModal.classList.add('hidden');
        learnState.active = false;
        lavaStart();
    });

    document.getElementById('pet-widget').addEventListener('click', () => {
        petRender(false);
        const stage = PET_STAGES[petStageFor(petGet('typing.pet.xp', 0))];
        gemmaSpeak(`${stage.name} says hi!`, { duration: 2500 });
    });
    petRender(false);
    document.getElementById('pet-follow-btn').addEventListener('click', petFollowToggle);
    // Session restore: a saved token keeps the user logged in across reloads.
    (async () => {
        let guestFlag = false;
        try { guestFlag = localStorage.getItem('typing.guest') === '1'; } catch (e) {}
        if (authToken()) {
            try { await api('/api/me'); } catch (e) { /* offline blip or expired; loadProgress handles 401 */ }
        } else if (!guestFlag) {
            // Don't nag with the login modal while the landing page is the entry
            // point (no account created & not started practicing yet).
            let acctCreated = false, startedFlag = false;
            try {
                acctCreated = localStorage.getItem('typing.account.created') === '1';
                startedFlag = localStorage.getItem('typing.started') === '1';
            } catch (e) {}
            if (acctCreated || startedFlag) showAuthModal('login');
        }
        loadProgress();
    })();
    // ======================================================================
    // ===== Home screen (typing.com style lessons browser) =====
    // ======================================================================
    // ======================================================================
    // ---- Landing page: shown when the visitor never created an account ---
    // ======================================================================
    const landingPage = document.getElementById('landing-page');
    const landingSigninBtn = document.getElementById('landing-signin-btn');
    const landingStartBtn = document.getElementById('landing-start-btn');
    const landingAccountBtn = document.getElementById('landing-account-btn');
    const landingQuizInput = document.getElementById('landing-quiz-input');
    const landingQuizTextEl = document.getElementById('landing-quiz-text');

    let lqWords = [], lqWord = 0, lqTyped = '', lqStart = null, lqErr = 0, lqDone = false;
    const LQ_POOL = ['the quick brown fox jumps over the lazy dog',
        'type fast and keep your eyes on the screen',
        'practice makes perfect every single day',
        'a small step each day becomes a big win',
        'roary the lion loves to type with friends'];

    function lqReset() {
        lqWords = LQ_POOL[Math.floor(Math.random() * LQ_POOL.length)].split(' ');
        lqWord = 0; lqTyped = ''; lqStart = null; lqErr = 0; lqDone = false;
        landingQuizInput.value = '';
        lqRender();
        document.getElementById('landing-quiz-time').textContent = '0.0s';
        document.getElementById('landing-quiz-wpm').textContent = '0';
        document.getElementById('landing-quiz-acc').textContent = '100';
        document.getElementById('landing-quiz-cta').innerHTML = '';
    }
    function lqRender() {
        const chars = [];
        lqWords.forEach((w, i) => {
            const cls = i < lqWord ? 'ok' : (i === lqWord ? 'cur' : '');
            for (const ch of w) chars.push(cls ? `<span class="${cls}">${ch}</span>` : ch);
            if (i < lqWords.length - 1) chars.push(' ');
        });
        landingQuizTextEl.innerHTML = chars.join('');
    }
    function lqStats() {
        if (lqStart) {
            const secs = (Date.now() - lqStart) / 1000;
            document.getElementById('landing-quiz-time').textContent = secs.toFixed(1) + 's';
            const correct = lqWords.slice(0, lqWord).join('').length;
            if (secs > 0.4) document.getElementById('landing-quiz-wpm').textContent = Math.round((correct / 5) / (secs / 60));
            const total = correct + lqErr;
            document.getElementById('landing-quiz-acc').textContent = total ? Math.round(100 * correct / total) : 100;
        }
    }
    if (landingQuizInput) {
        landingQuizInput.addEventListener('input', () => {
            if (lqDone) return;
            if (!lqStart) lqStart = Date.now();
            const target = lqWords[lqWord] + ' ';
            const v = landingQuizInput.value;
            if (v.startsWith(lqWords[lqWord])) {
                if (v.length >= target.length || (v.length && !target.startsWith(v))) {
                    // word completed (space) or diverged
                    if (v.trim() === lqWords[lqWord]) {
                        lqWord++; lqTyped = '';
                        landingQuizInput.value = '';
                        lqRender();
                        if (lqWord >= lqWords.length) {
                            lqDone = true;
                            lqStats();
                            const wpm = parseInt(document.getElementById('landing-quiz-wpm').textContent, 10) || 0;
                            document.getElementById('landing-quiz-cta').innerHTML =
                                `Nice typing — <b>${wpm} WPM</b>! Create an account to save your progress and unlock everything: `;
                            const btn = document.createElement('button');
                            btn.textContent = 'Create Account';
                            btn.addEventListener('click', () => showAuthModal('register'));
                            document.getElementById('landing-quiz-cta').appendChild(btn);
                        }
                    } else if (v.length > 0 && !target.startsWith(v)) {
                        lqErr++;
                    }
                }
            } else {
                lqErr++;
                landingQuizInput.value = '';
            }
            lqStats();
        });
    }
    const lqResetBtn = document.getElementById('landing-quiz-reset');
    if (lqResetBtn) lqResetBtn.addEventListener('click', lqReset);

    // ===== TypingTom-style landing: nav links, big buttons, showcase carousel =====
    const lnkCustom = document.getElementById('lnk-custom');
    const lnkGame = document.getElementById('lnk-game');
    const lnkTest = document.getElementById('lnk-test');
    const lnkLesson = document.getElementById('lnk-lesson');
    const landingTestBtn = document.getElementById('landing-test-btn');
    const landingGameBtn = document.getElementById('landing-game-btn');
    const landingDarkCheck = document.getElementById('landing-dark-check');

    function goPractice() {
        try { localStorage.setItem('typing.started', '1'); } catch (e) {}
        if (landingPage) landingPage.classList.add('home-hidden');
        const doneSteps = learnCompleted();
        const step = CURRICULUM.findIndex((_, i) => !doneSteps.includes(i));
        if (step === -1) loadLesson(0);
        else startLearnFromHome(step);
    }
    // (goPractice reuses the same flow as START PRACTICE)

    if (lnkCustom) lnkCustom.addEventListener('click', () => { goPractice(); setTimeout(() => { const cm = document.getElementById('custom-btn'); if (cm) cm.click(); }, 300); });
    if (lnkLesson) lnkLesson.addEventListener('click', () => { goPractice(); setTimeout(() => { const lb = document.getElementById('learn-btn'); if (lb) lb.click(); }, 300); });
    if (lnkTest) lnkTest.addEventListener('click', () => { goPractice(); setTimeout(() => { const db = document.getElementById('daily-btn'); if (db) db.click(); }, 300); });
    if (lnkGame) lnkGame.addEventListener('click', () => { goPractice(); setTimeout(() => { const pb = document.getElementById('pit-btn'); if (pb) pb.click(); }, 300); });

    if (landingTestBtn) landingTestBtn.addEventListener('click', () => {
        // jump to the landing quiz box and focus it
        const box = document.querySelector('.landing-quiz-box');
        if (box) box.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const inp = document.getElementById('landing-quiz-input');
        if (inp) setTimeout(() => inp.focus(), 400);
    });
    if (landingGameBtn) landingGameBtn.addEventListener('click', () => { goPractice(); setTimeout(() => { const pb = document.getElementById('pit-btn'); if (pb) pb.click(); }, 300); });

    // ---- Burger menu on the landing page ----
    const landingBurger = document.getElementById('landing-burger-btn');
    const landingMenu = document.getElementById('landing-menu');
    if (landingBurger && landingMenu) {
        landingBurger.addEventListener('click', (e) => {
            e.stopPropagation();
            landingMenu.classList.toggle('open');
        });
        // close menu when clicking anywhere else
        document.addEventListener('click', (e) => {
            if (!landingMenu.contains(e.target) && e.target !== landingBurger && !landingBurger.contains(e.target)) {
                landingMenu.classList.remove('open');
            }
        });
        landingMenu.querySelectorAll('.landing-menu-item').forEach((item) => {
            item.addEventListener('click', () => {
                landingMenu.classList.remove('open');
                const act = item.dataset.menu;
                if (act === 'lesson') { if (lnkLesson) lnkLesson.click(); }
                else if (act === 'custom') { if (lnkCustom) lnkCustom.click(); }
                else if (act === 'game') { if (lnkGame) lnkGame.click(); }
                else if (act === 'test') { if (lnkTest) lnkTest.click(); }
                else if (act === 'register') showAuthModal('register');
                else if (act === 'login') showAuthModal('login');
            });
        });
    }

    if (landingDarkCheck) landingDarkCheck.addEventListener('change', () => {
        document.body.classList.toggle('light-mode', !landingDarkCheck.checked);
    });

    // Showcase carousel
    const showcaseSlides = document.querySelectorAll('.showcase-slide');
    const showcaseDots = document.querySelectorAll('#showcase-dots .dot');
    let showcaseIdx = 0;
    function showSlide(i) {
        showcaseIdx = (i + showcaseSlides.length) % showcaseSlides.length;
        showcaseSlides.forEach((s, si) => s.classList.toggle('active', si === showcaseIdx));
        showcaseDots.forEach((d, di) => d.classList.toggle('active', di === showcaseIdx));
    }
    const showPrev = document.getElementById('showcase-prev');
    const showNext = document.getElementById('showcase-next');
    if (showPrev) showPrev.addEventListener('click', () => showSlide(showcaseIdx - 1));
    if (showNext) showNext.addEventListener('click', () => showSlide(showcaseIdx + 1));
    showcaseDots.forEach(d => d.addEventListener('click', () => showSlide(parseInt(d.dataset.dot, 10))));
    // auto-advance every 6s while the landing is visible
    setInterval(() => {
        if (landingPage && !landingPage.classList.contains('home-hidden')) showSlide(showcaseIdx + 1);
    }, 6000);
    if (landingSigninBtn) landingSigninBtn.addEventListener('click', () => showAuthModal('login'));
    if (landingAccountBtn) landingAccountBtn.addEventListener('click', () => showAuthModal('register'));
    if (landingStartBtn) landingStartBtn.addEventListener('click', () => {
        try { localStorage.setItem('typing.started', '1'); } catch (e) {}
        landingPage.classList.add('home-hidden');
        const doneSteps = learnCompleted();
        const step = CURRICULUM.findIndex((_, i) => !doneSteps.includes(i));
        if (step === -1) loadLesson(0);
        else startLearnFromHome(step);
    });

    function playCarIntro() {
        let intro = document.getElementById('car-intro');
        if (!intro) {
            intro = document.createElement('div');
            intro.id = 'car-intro';
            intro.className = 'car-intro';
            intro.innerHTML = '<div class="car-intro-road"><span class="car-intro-car">\u{1F697}</span></div>' +
                '<div class="car-intro-logo">Typing<span>Tom</span> <small>by Dave Coder</small></div>';
            document.body.appendChild(intro);
        } else {
            // replay: remove the finished fade-out and restart animations
            intro.classList.remove('car-intro-done');
            void intro.offsetWidth; // reflow to restart CSS animations
        }
        setTimeout(() => { if (intro) intro.remove(); }, 3000);
    }

    function maybeShowLanding() {
        let created = false, guestFlag = false;
        try {
            created = localStorage.getItem('typing.account.created') === '1';
            guestFlag = localStorage.getItem('typing.guest') === '1';
        } catch (e) {}
        const hasToken = typeof authToken === 'function' && authToken();
        let started = false;
        try { started = localStorage.getItem('typing.started') === '1'; } catch (e) {}
        if (created || guestFlag || hasToken || started) {
            if (landingPage) landingPage.classList.add('home-hidden');
            return false;
        }
        if (landingPage) {
            landingPage.classList.remove('home-hidden');
            const hs = document.getElementById('home-screen');
            if (hs) hs.classList.add('home-hidden');
            const gc = document.querySelector('.container');
            if (gc) gc.classList.add('home-hidden');
            lqReset();
            playCarIntro();
        }
        return true;
    }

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

        // Gauntlet item under Applied Typing.
        const appliedH3s = [...sidebar.querySelectorAll('h3')];
        const appliedH3 = appliedH3s.find(h => /applied/i.test(h.textContent)) || null;
        if (appliedH3 && !document.getElementById('home-gauntlet-item')) {
            const gi = document.createElement('div');
            gi.className = 'home-lesson-item';
            gi.id = 'home-gauntlet-item';
            const grec = (() => { try { return JSON.parse(localStorage.getItem('typing.gauntlet')) || {}; } catch (e) { return {}; } })();
            gi.innerHTML = `<span>\u2694\uFE0F Typing Gauntlet<span class="home-sub">3 brutal rounds${grec.mastered ? ' \u00b7 \u{1F3C6} mastered' : ''}</span></span>
                <span class="play-chip"><i class="fas ${grec.mastered ? 'fa-trophy' : 'fa-fire'}"></i></span>`;
            gi.addEventListener('click', () => { hideHomeScreen(); startGauntlet(0); });
            appliedH3.insertAdjacentElement('afterend', gi);
        }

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
    const UNIT_NAMES = ['Unit 1 — Getting Started', 'Unit 2 — Top Row Mastery', 'Unit 3 — Bottom Rows & Numbers', 'Unit 4 — Speed & Graduation'];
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

        const scoreDefs = { 'gm-catcher': 'pts', 'gm-rain': 'pts', 'gm-pit': 'crossed', 'gm-lava': 'cleared', 'gm-race': 'WPM', 'gm-daily': 'WPM', 'gm-custom': 'WPM', test: 'WPM', gauntlet: 'WPM' };
        const scoreRows = Object.keys(GAME_SCORE_DEFS).map(k => {
            const def = GAME_SCORE_DEFS[k], rec = gameScores()[k];
            return `<tr><td class="ttl">${def.name}</td><td>${rec ? `<b>${rec.value}</b> ${def.suffix}` : '—'}</td></tr>`;
        }).join('');
        const gameRows = scoreRows + Object.entries(gamesBest)
            .filter(([k]) => !GAME_SCORE_DEFS[k])
            .map(([k, v]) => `<tr><td class="ttl">${esc(k)}</td><td>${v}</td></tr>`).join('');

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
        document.getElementById('home-panel-title').textContent = homeUnitName();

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

    // ============================================================
    // ---- STORE: coins, purchases, boosters ---------------------
    // ============================================================
    const STORE_CATALOG = [
        // Themes (apply a theme, like the Themes tab)
        { id: 'th-light',    cat: 'theme',   name: 'Daylight Theme',     emoji: '☀️', cost: 40,  desc: 'A bright, airy look for daylight typing.' },
        { id: 'th-forest',   cat: 'theme',   name: 'Jungle Theme',       emoji: '🌴', cost: 50,  desc: 'Deep green foliage for jungle missions.' },
        { id: 'th-emerald',  cat: 'theme',   name: 'Emerald Theme',      emoji: '💚', cost: 60,  desc: 'A soothing green look for calm typing.' },
        { id: 'th-paper',    cat: 'theme',   name: 'Paper Theme',        emoji: '📜', cost: 50,  desc: 'Old parchment and ink — type like a scribe.' },
        { id: 'th-sunset',   cat: 'theme',   name: 'Sunset Theme',       emoji: '🌇', cost: 60,  desc: 'Warm orange evenings on your screen.' },
        { id: 'th-rainbow',  cat: 'theme',   name: 'Rainbow Theme',      emoji: '🌈', cost: 120, desc: 'An animated rainbow wash behind your words.' },
        { id: 'th-ocean',    cat: 'theme',   name: 'Ocean Theme',        emoji: '🌊', cost: 80,  desc: 'Deep blue waves and sea-glass text.' },
        { id: 'th-candy',    cat: 'theme',   name: 'Candy Pop Theme',    emoji: '🍬', cost: 100, desc: 'Bubblegum pinks and sweet pastels.' },
        { id: 'th-galaxy',   cat: 'theme',   name: 'Galaxy Theme',       emoji: '🌌', cost: 150, desc: 'Typing among the stars.' },
        // Games
        { id: 'gm-catcher',  cat: 'game',    name: 'Word Catcher',       emoji: '🍎', cost: 50,  desc: 'Catch falling words before they land!' },
        { id: 'gm-rain',     cat: 'game',    name: 'Word Rain',          emoji: '🌧', cost: 50,  desc: 'Type the words before they drop.' },
        { id: 'gm-pit',      cat: 'game',    name: 'Pit Run',            emoji: '🌋', cost: 80,  desc: 'Leap the pits with fast, accurate typing.' },
        { id: 'gm-lava',     cat: 'game',    name: 'Lava Leap',          emoji: '\u{1F30B}', cost: 90,  desc: 'Hop the lava rocks — one wrong letter and you sizzle!' },
        { id: 'gm-race',     cat: 'game',    name: 'Cheetah Race',       emoji: '🐆', cost: 80,  desc: 'Race a cheetah across the savanna.' },
        { id: 'gm-daily',    cat: 'game',    name: 'Daily Challenge',    emoji: '🌟', cost: 40,  desc: 'A fresh typing challenge every day.' },
        { id: 'gm-custom',   cat: 'game',    name: 'Type Your Own',      emoji: '✏️', cost: 30, desc: 'Type any text you paste in yourself.' },
        // Boosters & perks
        { id: 'bs-doublecoin', cat: 'booster', name: 'Double Coins (10 min)', emoji: '✨', cost: 40,  desc: 'Earn 2x coins from every correct keystroke for 10 minutes.', once: false },
        { id: 'bs-theme-spin', cat: 'booster', name: 'Mystery Theme Spin',    emoji: '🎁', cost: 30,  desc: 'Random theme unlock — could be a bargain or a jackpot!', once: false },
        { id: 'bs-starboost',  cat: 'booster', name: 'Star Boost',            emoji: '⭐', cost: 50,  desc: 'A golden sparkle trail chases your cursor for 10 minutes.', once: false },
        { id: 'bs-pack100',    cat: 'booster', name: '+100 Coins Pack',       emoji: '\u{1FA99}', cost: 0,   desc: 'A free top-up of 100 coins. One per day!', once: false, daily: true },
    ];
    const STORE_MYSTERY = [
        { key: 'dark', label: 'Midnight 🌙', cost: 0 },
        { key: 'emerald', label: 'Emerald 💚', cost: 60 },
        { key: 'sunset', label: 'Sunset 🌇', cost: 60 },
        { key: 'ocean', label: 'Ocean 🌊', cost: 80 },
        { key: 'candy', label: 'Candy Pop 🍬', cost: 100 },
        { key: 'galaxy', label: 'Galaxy 🌌', cost: 150 },
    ];

    function storeGet(key, dflt) {
        try { const v = localStorage.getItem(key); return v === null ? dflt : JSON.parse(v); } catch (e) { return dflt; }
    }
    function storeSet(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) {} }

    function coinsGet() {
        const base = storeGet('typing.coins', 0);
        const bonus = storeGet('typing.coins.bonus', 0);
        return base + bonus;
    }
    function coinsAdd(n) {
        if (n <= 0) return;
        if (coinMultActive()) { n *= 2; }
        const base = storeGet('typing.coins', 0) + n;
        storeSet('typing.coins', base);
        coinsRefreshBadge();
    }
    function coinsSpend(n) {
        if (coinsGet() < n) return false;
        // Spend from bonus pool first so the base pool survives multiplier edge cases.
        const bonus = storeGet('typing.coins.bonus', 0);
        const fromBonus = Math.min(bonus, n);
        storeSet('typing.coins.bonus', bonus - fromBonus);
        storeSet('typing.coins', storeGet('typing.coins', 0) - (n - fromBonus));
        coinsRefreshBadge();
        return true;
    }
    function coinMultActive() {
        const until = storeGet('typing.boost.doublecoin.until', 0);
        return Date.now() < until;
    }
    function coinMultRemaining() {
        return Math.max(0, Math.ceil((storeGet('typing.boost.doublecoin.until', 0) - Date.now()) / 60000));
    }
    function coinsRefreshBadge() {
        const el = document.getElementById('home-coins-n');
        if (el) el.textContent = String(coinsGet());
    }

    // ---- +100 COINS: one-time welcome grant -------------------
    function grantWelcomeCoins() {
        if (storeGet('typing.coins.welcome100', false)) return;
        storeSet('typing.coins.welcome100', true);
        coinsAdd(100);
        if (typeof showToast === 'function') {
            showToast('\u{1F389} +100 coins welcome bonus added to your wallet!', 'success');
        }
        if (typeof confettiBurst === 'function') { try { confettiBurst(60); } catch (e) {} }
        coinsRefreshBadge();
    }
    // Run the grant shortly after load so the toast has somewhere to appear.
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => setTimeout(grantWelcomeCoins, 800));
    } else {
        setTimeout(grantWelcomeCoins, 800);
    }
    function storeOwned(id) { return storeGet('typing.store.owned', []).includes(id); }
    function storeBuy(id) {
        const item = STORE_CATALOG.find(x => x.id === id);
        if (!item) return false;
        if (item.once && storeOwned(id)) return false;
        if (item.daily) {
            const last = storeGet('typing.store.daily.' + id, 0);
            if (Date.now() - last < 24 * 60 * 60 * 1000) {
                showToast('Come back tomorrow for another free pack! ⏰', 'error');
                return false;
            }
        }
        if (!coinsSpend(item.cost)) {
            showToast(`Not enough coins! You need ${item.cost - coinsGet()} more. 🪙`, 'error');
            playFailSound();
            return false;
        }
        // Mark the purchase as owned so it leaves the shop for good.
        if (!storeOwned(id)) {
            const owned = storeGet('typing.store.owned', []);
            owned.push(id);
            storeSet('typing.store.owned', owned);
        }
        playBadgeSound();
        applyStoreItem(item);
        renderStorePage();
        return true;
    }
    function applyStoreItem(item) {
        if (item.id.startsWith('th-')) {
            const name = item.id.slice(3);
            if (typeof applyTheme === 'function' && THEMES[name]) { applyTheme(name); storeSet('typing.store.theme.' + name, true); }
            showToast(`Unlocked & applied ${item.emoji} ${item.name}!`, 'success');
            confettiBurst(60);
        } else if (item.id === 'bs-doublecoin') {
            const until = Math.max(Date.now(), storeGet('typing.boost.doublecoin.until', 0)) + 10 * 60000;
            storeSet('typing.boost.doublecoin.until', until);
            showToast(`✨ Double coins active for ${Math.round((until - Date.now()) / 60000)} minutes!`, 'success');
        } else if (item.id === 'bs-starboost') {
            const until = Math.max(Date.now(), storeGet('typing.boost.star.until', 0)) + 10 * 60000;
            storeSet('typing.boost.star.until', until);
            showToast(`⭐ Star trail active for ${Math.round((until - Date.now()) / 60000)} minutes!`, 'success');
        } else if (item.id === 'bs-pack100') {
            storeSet('typing.store.daily.bs-pack100', Date.now());
            coinsAdd(100);
            showToast('\u{1FA99} +100 coins added to your wallet!', 'success');
            confettiBurst(60);
        } else if (item.id === 'bs-theme-spin') {
            const pick = STORE_MYSTERY[Math.floor(Math.random() * STORE_MYSTERY.length)];
            showToast(`🎁 The mystery box gave you: ${pick.label}!${pick.cost ? ` (worth ${pick.cost} 🪙)` : ''}`, 'success');
            if (pick.cost > 50) { coinsAdd(Math.floor(pick.cost / 2)); confettiBurst(80); }
        }
    }

    function renderStorePage() {
        const box = document.getElementById('home-store-page');
        if (!box) return;
        const esc = t => String(t).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
        const mult = coinMultActive() ? `<div class="store-mult-note">✨ Double Coins active — ${coinMultRemaining()} min left!</div>` : '';
        const section = (title, icon) => `
            <div class="store-section-h">${icon} ${title}</div>
            <div class="store-grid">
                ${STORE_CATALOG.filter(it => it.cat === title.split(' ')[0].toLowerCase() && !storeOwned(it.id)).map(it => {
                    const owned = it.once && storeOwned(it.id);
                    const afford = coinsGet() >= it.cost;
                    let claimed = false;
                    if (it.daily) {
                        const last = storeGet('typing.store.daily.' + it.id, 0);
                        claimed = Date.now() - last < 24 * 60 * 60 * 1000;
                    }
                    const disabled = owned || claimed;
                    const btnLabel = owned ? '✓ Owned' : claimed ? '✓ Claimed — back tomorrow' : afford ? 'Claim' : 'Need ' + (it.cost - coinsGet()) + ' more';
                    return `<div class="store-card${disabled ? ' owned' : ''}${afford || disabled ? '' : ' poor'}">
                        <div class="store-card-emoji">${it.emoji}</div>
                        <div class="store-card-name">${esc(it.name)}</div>
                        <div class="store-card-desc">${esc(it.desc)}</div>
                        <div class="store-card-row">
                            <span class="store-price">🪙 ${it.cost}</span>
                            <button class="store-buy-btn" data-buy="${it.id}" ${disabled ? 'disabled' : ''}>
                                ${btnLabel}
                            </button>
                        </div>
                    </div>`;
                }).join('')}
            </div>`;
        box.innerHTML = `
            <div class="prog-hero">
                <div class="prog-hero-left">
                    <div class="prog-avatar">🛒</div>
                    <div>
                        <div class="prog-title">Store</div>
                        <div class="prog-sub">Earn coins by typing practice — then spend them here! You have <b>🪙 ${coinsGet()}</b></div>
                    </div>
                </div>
            </div>
            ${mult}
            ${section('theme Themes', '🎨')}
            ${section('game Games', '🎲')}
            ${section('booster Boosters', '⚡')}`;
        box.querySelectorAll('.store-buy-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                if (storeBuy(btn.dataset.buy)) {
                    showToast('Purchase complete! 🎉', 'success');
                    if (typeof buddyCelebrate === 'function') buddyCelebrate();
                }
            });
        });
    }

    // ---------- Pets page (typing.com style: stats bar, pasture, collection) ----------
    function renderPetsPage() {
        const box = document.getElementById('home-pets-page');
        if (!box) return;
        const owned = petsOwned();
        const stats = homeStats();
        const wpm = stats.best_wpm || 0;
        const acc = stats.best_accuracy || 100;
        const secs = stats.total_practice_seconds || 0;
        const timeStr = Math.floor(secs / 60) + ':' + String(Math.round(secs % 60)).padStart(2, '0');

        const pasturePets = PET_SPECIES.filter(s => owned.includes(s.id)).map(sp => {
            const svg = (typeof window.petSpriteSvg === 'function') ? window.petSpriteSvg(sp.id, 2) : '';
            return '<span class="pasture-pet" data-pasture-pet="' + sp.id + '" title="' + sp.name + ' - click to pat!">' + svg + '</span>';
        }).join('');

        const rarities = ['COMMON', 'RARE', 'EPIC', 'LEGENDARY'];
        const sections = rarities.map(rarity => {
            const row = PET_SPECIES.filter(s => (s.rarity || 'COMMON') === rarity);
            if (!row.length) return '';
            const cards = row.map(sp => {
                const has = owned.includes(sp.id);
                const equipped = petSpeciesId() === sp.id;
                const svg = (typeof window.petSpriteSvg === 'function') ? window.petSpriteSvg(sp.id, has ? 2 : 1) : '';
                const name = has ? sp.name : '???';
                const sub = has
                    ? (equipped ? '<div class="pcard-sub gold">\u2B50 With you now</div>' : '<div class="pcard-sub">Owned \u2713</div>')
                    : '<div class="pcard-sub price">\u{1FA99} ' + sp.cost + '</div>';
                const action = has
                    ? (equipped ? '' : '<div class="pcard-btn" data-pet-equip="' + sp.id + '">Equip</div>')
                    : '<div class="pcard-btn buy" data-pet-buy="' + sp.id + '">Adopt</div>';
                return '<div class="pcard' + (has ? ' owned' : ' locked') + (equipped ? ' equipped' : '') + '">' +
                    '<div class="pcard-art' + (has ? '' : ' silhouette') + '">' + svg + '</div>' +
                    '<div class="pcard-name">' + name + '</div>' + sub + action + '</div>';
            }).join('');
            return '<div class="rarity-banner"><span class="rarity-pill rarity-' + rarity.toLowerCase() + '">' + rarity + '</span></div>' +
                '<div class="pet-panel"><div class="pet-panel-grid">' + cards + '</div></div>';
        }).join('');

        box.innerHTML = `
            <div class="pp-stats">
                <div class="pp-stat"><span class="pp-ico">⚡</span><div><small>Avg. Speed</small><b>${wpm} <em>WPM</em></b></div></div>
                <div class="pp-stat"><span class="pp-ico">🎯</span><div><small>Avg. Acc.</small><b>${acc}%</b></div></div>
                <div class="pp-stat"><span class="pp-ico">⏱</span><div><small>Typing Time</small><b>${timeStr}</b></div></div>
                <div class="pp-stat"><span class="pp-ico">🪙</span><div><small>Coins</small><b>${coinsGet()}</b></div></div>
            </div>

            <div class="store-section-h">🛖 Your Pet Pasture (${owned.length}/${PET_SPECIES.length} adopted)</div>
            <div class="pet-pasture" id="pet-pasture">
                <div class="pasture-fence"></div>
                <div class="pasture-grass"></div>
                <div class="pasture-flowers">🌷 🌷 🌷</div>
                <div class="pasture-pets" id="pasture-pets">${pasturePets || '<span class="pasture-empty">Adopt pets below and they\'ll play here!</span>'}</span>
                </div>
                <div class="pasture-gate">🚪</div>
            </div>

            <div class="store-section-h">🐾 Pet Collection</div>
            ${sections}

            <div class="pet-tip">💡 Tip: pass typing lessons and play games to earn coins, then adopt more pets! Click a pet in the pasture to pat it (+2 XP).</div>`;

        petPastureStart();
        box.querySelectorAll('[data-pet-buy]').forEach(b => b.addEventListener('click', () => petAdopt(b.dataset.petBuy)));
        box.querySelectorAll('[data-pet-equip]').forEach(b => b.addEventListener('click', () => {
            storeSet('typing.pet.species', b.dataset.petEquip);
            playBadgeSound();
            petRender(true);
            renderPetsPage();
        }));
    }

    // Pets wandering around the pasture scene
    let pastureTimer = null;
    function petPastureStart() {
        if (pastureTimer) { clearInterval(pastureTimer); pastureTimer = null; }
        const pets = document.querySelectorAll('#pasture-pets .pasture-pet');
        if (!pets.length) return;
        const state = [];
        pets.forEach(el => {
            state.push({ el, x: 8 + Math.random() * 78, y: 20 + Math.random() * 55,
                         dx: (Math.random() < .5 ? -1 : 1) * (0.05 + Math.random() * 0.07),
                         dy: (Math.random() < .5 ? -1 : 1) * (0.03 + Math.random() * 0.04) });
        });
        pets.forEach(el => {
            el.addEventListener('click', () => {
                el.classList.remove('boing'); void el.offsetWidth; el.classList.add('boing');
                petAddXp(2);
                showToast('\u{1F49B} Your pet loves the pats! +2 XP', 'success');
            });
        });
        pastureTimer = setInterval(() => {
            state.forEach(p => {
                p.x += p.dx; p.y += p.dy;
                if (p.x < 3 || p.x > 86) p.dx = -p.dx;
                if (p.y < 15 || p.y > 78) p.dy = -p.dy;
                p.el.style.left = p.x + '%';
                p.el.style.top = p.y + '%';
                p.el.classList.toggle('flip-x', p.dx < 0);
            });
        }, 60);
    }

    function hideHomeScreen() {
        if (!homeScreen) return;
        homeScreen.classList.add('home-hidden');
        const c = document.querySelector('.container');
        if (c) c.classList.remove('home-hidden');
    }
    function showHomeScreen() {
        if (!homeScreen) return;
        const lp0 = document.getElementById('landing-page');
        if (lp0) lp0.classList.add('home-hidden');
        gameContainerEl.classList.add('home-hidden');
        homeScreen.classList.remove('home-hidden');
        renderHome();
        if (pastureTimer) { clearInterval(pastureTimer); pastureTimer = null; }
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
                // Clear only on an exact catch. Partial matches must stay in
                // the box so the player can keep typing the rest of the word.
                const caught = miniGame.tryWord && miniGame.tryWord(v);
                if (caught) inp.value = '';
                else {
                    // If what was typed doesn't match ANY falling word yet,
                    // clear it right away so a typo doesn't block the game.
                    const anyPartial = miniGame.anyPartialMatch ? miniGame.anyPartialMatch(v) : true;
                    if (!anyPartial) inp.value = '';
                }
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
        miniGame.anyPartialMatch = null;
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
        miniGame.anyPartialMatch = (typed) => words.some(wd => wd.text.startsWith(typed));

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
            gameScoreForKey('catcher', miniGame.score);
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
        miniGame.anyPartialMatch = (typed) => words.some(wd => wd.text.startsWith(typed));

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
            gameScoreForKey('rain', miniGame.score);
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
            const storeBox = document.getElementById('home-store-page');
            const petsBox = document.getElementById('home-pets-page');
            const testsBox0 = document.getElementById('home-tests-page');
            const panelBox = document.querySelector('.home-panel');
            if (tab === 'progress' && progBox) {
                // Show the dedicated progress page.
                gamesBox.classList.add('home-hidden');
                if (panelBox) panelBox.classList.add('home-hidden');
                if (storeBox) storeBox.classList.add('home-hidden');
                renderProgressPage();
                progBox.classList.remove('home-hidden');
                return;
            }
            if (tab === 'store' && storeBox) {
                // Show the store page.
                gamesBox.classList.add('home-hidden');
                if (panelBox) panelBox.classList.add('home-hidden');
                const tb2 = document.getElementById('home-tests-page');
                if (tb2) tb2.classList.add('home-hidden');
                if (themesBox) themesBox.classList.add('home-hidden');
                if (progBox) progBox.classList.add('home-hidden');
                renderStorePage();
                storeBox.classList.remove('home-hidden');
                return;
            }
            const testsBox = document.getElementById('home-tests-page');
            if (petsBox) petsBox.classList.add('home-hidden');
            if (testsBox) testsBox.classList.add('home-hidden');
            const storeBox2 = document.getElementById('home-store-page');
            if (storeBox2) storeBox2.classList.add('home-hidden');
            if (tab === 'tests' && testsBox) {
                // Dedicated typing-tests page.
                gamesBox.classList.add('home-hidden');
                if (progBox) progBox.classList.add('home-hidden');
                if (themesBox) themesBox.classList.add('home-hidden');
                if (panelBox) panelBox.classList.add('home-hidden');
                renderTestsPage();
                testsBox.classList.remove('home-hidden');
                return;
            }
            if (tab === 'pets') {
                // Dedicated pets page.
                gamesBox.classList.add('home-hidden');
                if (progBox) progBox.classList.add('home-hidden');
                if (storeBox) storeBox.classList.add('home-hidden');
                if (panelBox) panelBox.classList.add('home-hidden');
                if (themesBox) themesBox.classList.add('home-hidden');
                if (testsBox0) testsBox0.classList.add('home-hidden');
                renderPetsPage();
                petsBox.classList.remove('home-hidden');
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
            if (panelBox) panelBox.classList.toggle('home-hidden', tab === 'games');
            if (tab === 'games') { renderGamesGrid(); gamesBox.classList.remove('home-hidden'); }
            else gamesBox.classList.add('home-hidden');
        });
    });

    // ---------- Games grid with for-sale locks ----------
    const GAMES_CATALOG = [
        { key: 'catcher', emoji: '\u{1F34E}',       art: '\u{1F9BA}', name: 'Word Catcher',    theme: 'catcher', cost: 50, item: 'gm-catcher', tag: 'Catch falling words before they land!' },
        { key: 'rain',    emoji: '\u{1F327}\uFE0F', art: '\u{1F327}\uFE0F', name: 'Word Rain',       theme: 'rain',    cost: 50, item: 'gm-rain',    tag: 'Type through the downpour!' },
        { key: 'pit',     emoji: '\u{1F573}\uFE0F', art: '\u{1F573}\uFE0F', name: 'Pit Run',         theme: 'pit',     cost: 80, item: 'gm-pit',     tag: 'Leap over pits with every word!' },
        { key: 'lava',    emoji: '\u{1F30B}',       art: '\u{1F30B}', name: 'Lava Leap',       theme: 'lava',    cost: 90, item: 'gm-lava',    tag: 'Hop the stepping stones before you burn!' },
        { key: 'race',    emoji: '\u{1F406}',       art: '\u{1F3C1}', name: 'Cheetah Race',    theme: 'race',    cost: 80, item: 'gm-race',    tag: 'Race the fastest runner on two legs!' },
        { key: 'daily',   emoji: '\u2B50',          art: '\u{1F31E}', name: 'Daily Challenge', theme: 'daily',   cost: 40, item: 'gm-daily',   tag: 'One fresh test every single day!' },
        { key: 'custom',  emoji: '\u270F\uFE0F',    art: '\u{1F4DD}', name: 'Type Your Own',   theme: 'custom',  cost: 30, item: 'gm-custom',  tag: 'Type your own words, your own way!' },
    ];
    function gameUnlocked(g) {
        return g.cost === 0 || storeOwned(g.item);
    }
    function launchGame(key) {
        showHomeScreen();
        if (key === 'pit') { document.getElementById('pit-modal').classList.remove('hidden'); }
        else if (key === 'catcher') { openMiniGame('catcher'); }
        else if (key === 'rain') { openMiniGame('rain'); }
        else if (key === 'daily') { document.getElementById('daily-btn').click(); }
        else if (key === 'custom') { document.getElementById('custom-modal').classList.remove('hidden'); }
        else if (key === 'lava') { document.getElementById('lava-modal').classList.remove('hidden'); }
        else if (key === 'race') { loadLesson(2); if (state.activeLesson) state.activeLesson.isCheetahRace = true; }
    }
    // ---------- Game scores: every game tracks a best score ----------
    const GAME_SCORE_DEFS = {
        'gm-catcher': { name: 'Word Catcher',   suffix: 'pts',  higher: true  },
        'gm-rain':    { name: 'Word Rain',      suffix: 'pts',  higher: true  },
        'gm-pit':     { name: 'Pit Run',        suffix: 'crossed', higher: true },
        'gm-lava':    { name: 'Lava Leap',      suffix: 'cleared', higher: true },
        'gm-race':    { name: 'Cheetah Race',   suffix: 'WPM',  higher: true  },
        'gm-daily':   { name: 'Daily Challenge', suffix: 'WPM', higher: true  },
        'gm-custom':  { name: 'Type Your Own',  suffix: 'WPM',  higher: true  },
        'test':       { name: 'Speed Test',     suffix: 'WPM',  higher: true  },
        'gauntlet':   { name: 'Typing Gauntlet', suffix: 'WPM', higher: true  },
        'puzzle.easy':   { name: 'Puzzle (Easy)',   suffix: 'WPM', higher: true },
        'puzzle.normal': { name: 'Puzzle (Normal)', suffix: 'WPM', higher: true },
        'puzzle.hard':   { name: 'Puzzle (Hard)',   suffix: 'WPM', higher: true },
    };
    const GAME_SCORE_KEY = 'typing.game.scores';
    function gameScores() {
        try { return JSON.parse(localStorage.getItem(GAME_SCORE_KEY) || '{}'); } catch (e) { return {}; }
    }
    // Records a game score; returns true when it's a new personal best.
    function gameScoreSubmit(key, value) {
        const def = GAME_SCORE_DEFS[key];
        if (!def || !isFinite(value)) return false;
        const all = gameScores();
        const prev = all[key];
        const isBest = !prev || (def.higher ? value > prev.value : value < prev.value);
        if (isBest) {
            all[key] = { value, at: Date.now() };
            try { localStorage.setItem(GAME_SCORE_KEY, JSON.stringify(all)); } catch (e) {}
            if (prev) {
                if (typeof showToast === 'function') showToast(`\u{1F3C6} New ${def.name} best: ${value} ${def.suffix}! (was ${prev.value})`, 'success');
                if (typeof playSuperStarSound === 'function') playSuperStarSound();
            }
        }
        return isBest;
    }
    // Convenience: submit a score for a GAMES_CATALOG key (catcher/rain/pit/...).
    function gameScoreForKey(gameKey, value) {
        const g = GAMES_CATALOG.find(x => x.key === gameKey);
        return g ? gameScoreSubmit(g.item, value) : false;
    }
    function gameScoreText(key) {
        const def = GAME_SCORE_DEFS[key];
        const rec = gameScores()[key];
        return def ? (rec ? `${rec.value} ${def.suffix}` : '\u2014') : '\u2014';
    }

    function renderGamesGrid() {
        const gamesBox = document.getElementById('home-games');
        if (!gamesBox) return;
        gamesBox.dataset.filled = '1';
        const shopGames = GAMES_CATALOG.filter(g => g.cost === 0 || !storeOwned(g.item));
        gamesBox.innerHTML = `<div class="home-games-head">\u{1F3AE} Games \u2014 the \u{1F512} ones are for sale: buy once, play forever &mdash; bought games leave the shop for good!</div>` + shopGames.map(g => {
            const owned = gameUnlocked(g);
            const bestTxt = gameScoreText(g.item);
            const words = g.name.split(' ');
            const titleHtml = words.length > 1
                ? `<span class="t1">${words[0]}</span><span class="t2">${words.slice(1).join(' ')}</span>`
                : `<span class="t1">${g.name}</span>`;
            return `<div class="home-game-card theme-${g.theme}${owned ? '' : ' game-locked'}" data-game="${g.key}">
                <div class="gc-thumb">
                    <span class="gc-emoji e1">${g.emoji}</span>
                    <span class="gc-emoji e2">${g.emoji}</span>
                    <span class="gc-emoji e3">${g.emoji}</span>
                    <div class="gc-title">${titleHtml}</div>
                    ${owned ? '' : '<span class="gc-lock">\u{1F512}</span>'}
                </div>
                <div class="g-name">${g.name}</div>
                <div class="g-tag">${g.tag}</div>
                ${owned ? `<button class="g-play">\u25B6 Play</button>` : `<div class="game-price">\u{1FA99} ${g.cost}</div>`}
                ${owned && bestTxt !== '\u2014' ? `<div class="g-best">\u{1F3C6} Best: ${bestTxt}</div>` : ''}
            </div>`;
        }).join('');
        gamesBox.querySelectorAll('.home-game-card').forEach(gc => {
            gc.addEventListener('click', () => {
                const g = GAMES_CATALOG.find(x => x.key === gc.dataset.game);
                if (!g) return;
                if (gameUnlocked(g)) { launchGame(g.key); return; }
                if (storeBuy(g.item)) { renderGamesGrid(); launchGame(g.key); }
            });
        });
    }
    // ---------- Typing Puzzle: Easy / Normal / Hard word scrambles ----------
    const PUZZLE_WORDS = {
        easy: ['cat','dog','sun','hat','cup','bed','run','red','big','box','fox','pig','jam','net','map','van','leg','owl','pin','ten','bus','fan','hot','log'],
        normal: ['apple','brick','cloud','dance','eagle','flame','grape','house','juice','lemon','mouse','night','ocean','piano','quiet','river','stone','tiger','umbra','voice','water','yacht','beach','plant'],
        hard: ['keyboard','jellyfish','labyrinth','magnetic','notebook','pumpkin','raspberry','sandwich','thunder','umbrella','vacuum','wizard','xylophone','yesterday','adventure','butterfly','chocolate','dangerous','emergency','frequency','gymnastics','helicopter','invisible','kangaroo','mysterious','navigation','orchestra','paragraph','revolution','symphony']
    };
    const PUZZLE_LEVELS = {
        easy:   { label: 'Easy',   emoji: '\u{1F331}', count: 5, targetWpm: 12, targetAcc: 90, reward: 30 },
        normal: { label: 'Normal', emoji: '\u2B50',  count: 5, targetWpm: 20, targetAcc: 92, reward: 60 },
        hard:   { label: 'Hard',   emoji: '\u{1F525}', count: 4, targetWpm: 28, targetAcc: 95, reward: 110 }
    };
    // Shuffle a word's letters, guaranteeing it doesn't stay scrambled-identical.
    function puzzleScramble(word) {
        if (word.length < 4) {
            // Short words: swap two letters.
            const a = word.split('');
            [a[0], a[1]] = [a[1], a[0]];
            return a.join('');
        }
        let out = word;
        let guard = 0;
        while (out === word && guard++ < 10) {
            out = word.split('').sort(() => Math.random() - 0.5).join('');
        }
        return out;
    }
    function startTypingPuzzle(levelKey) {
        const cfg = PUZZLE_LEVELS[levelKey];
        if (!cfg) return;
        const pool = PUZZLE_WORDS[levelKey] || PUZZLE_WORDS.easy;
        const picks = [];
        while (picks.length < cfg.count) {
            const w = pool[Math.floor(Math.random() * pool.length)];
            if (!picks.includes(w)) picks.push(w);
        }
        // Puzzle text = scrambled words separated by spaces; the typer rebuilds
        // each word while solving. The displayed hint goes in the quest line.
        const scrambled = picks.map(puzzleScramble).join(' ');
        const hint = picks.join(' ');
        const hs = document.getElementById('home-screen');
        if (hs) hs.classList.add('home-hidden');
        const cont = document.querySelector('.container');
        if (cont) cont.classList.remove('home-hidden');
        const lesson = {
            title: `${cfg.emoji} Typing Puzzle — ${cfg.label}`,
            quest: `Unscramble the letters and type the real words! ${cfg.count} hidden words. No hints — good luck!`,
            text: scrambled,
            targetWpm: cfg.targetWpm, targetAcc: cfg.targetAcc,
            isChallenge: true, isPuzzle: true, puzzleLevel: levelKey, puzzleReward: cfg.reward,
            puzzleWords: picks.slice()
        };
        puzzleReset(picks);
        startLesson(lesson);
    }
    // ---------- Bible Quiz: multiple-choice quiz with streaks & reviews ----------
    const BIBLE_QUIZ = {
        easy: [
            { q: "Who built the ark?", a: "Noah" },
            { q: "Who was thrown into the lions' den?", a: "Daniel" },
            { q: "Who was swallowed by a big fish?", a: "Jonah" },
            { q: "Who was the first man?", a: "Adam" },
            { q: "Who was the first woman?", a: "Eve" },
            { q: "Who killed Goliath?", a: "David" },
            { q: "Who received the Ten Commandments?", a: "Moses" },
            { q: "Who was the strongest judge?", a: "Samson" },
            { q: "Who was the father of Isaac?", a: "Abraham" },
            { q: "In which city was Jesus born?", a: "Bethlehem" },
            { q: "Who baptized Jesus?", a: "John" },
            { q: "What is the first book of the Bible?", a: "Genesis" },
            { q: "What is the last book of the Bible?", a: "Revelation" },
            { q: "How many days did it rain in the flood?", a: "40" },
            { q: "Who was tossed into a furnace of fire? Shadrach, Meshach and...?", a: "Abednego" },
            { q: "Who denied Jesus three times?", a: "Peter" },
            { q: "Which animal spoke to Balaam?", a: "Donkey" },
            { q: "What was the name of Jesus' earthly father?", a: "Joseph" },
            { q: "Who walked on water with Jesus?", a: "Peter" },
            { q: "What did God create on the first day?", a: "Light" }
        ],
        normal: [
            { q: "Which king built the first temple in Jerusalem?", a: "Solomon" },
            { q: "Who succeeded Moses?", a: "Joshua" },
            { q: "Which judge killed a thousand men with a donkey's jawbone?", a: "Samson" },
            { q: "Who was thrown into the lions' den and was unharmed?", a: "Daniel" },
            { q: "Which sea did Moses part?", a: "Red Sea" },
            { q: "Who was the wife of Abraham?", a: "Sarah" },
            { q: "Which apostle was a tax collector?", a: "Matthew" },
            { q: "Who betrayed Jesus for thirty pieces of silver?", a: "Judas" },
            { q: "Which book contains the Psalms?", a: "Psalms" },
            { q: "Who was taken to heaven in a whirlwind?", a: "Elijah" },
            { q: "Which king was swallowed by a great fish?", a: "Jonah" },
            { q: "Who wrote most of the letters in the New Testament?", a: "Paul" },
            { q: "In which city was Paul traveling when he had a vision?", a: "Damascus" },
            { q: "Who was the high priest who tore his robe at Jesus' trial?", a: "Caiaphas" },
            { q: "What did Jesus turn water into at Cana?", a: "Wine" },
            { q: "How many books are in the Bible?", a: "66" },
            { q: "Who was the longest-lived man in the Bible?", a: "Methuselah" },
            { q: "Which disciple was called the Doubter?", a: "Thomas" },
            { q: "Who was the Roman governor who washed his hands?", a: "Pilate" },
            { q: "Which wilderness did the Israelites wander for 40 years?", a: "Wilderness" }
        ],
        hard: [
            { q: "Which high priest's sentence against Jesus was overturned by Pilate?", a: "Caiaphas" },
            { q: "Who was king of Israel when David became king?", a: "Saul" },
            { q: "Which prophet hid the Israelites from the angel of death?", a: "Moses" },
            { q: "In which book is the battle of Gog and Magog found?", a: "Ezekiel" },
            { q: "Who was the high priest torn before during Jesus' trial?", a: "Caiaphas" },
            { q: "Which epistle is called the Mount Everest of faith?", a: "Hebrews" },
            { q: "Who was the first martyr of the early church?", a: "Stephen" },
            { q: "Which king of Judah saw the copy of the Law in the temple?", a: "Josiah" },
            { q: "Who interpreted Pharaoh's dreams seven years ahead?", a: "Joseph" },
            { q: "Which book says 'the joy of the LORD is your strength'?", a: "Nehemiah" },
            { q: "What was the name of Abraham's servant who found Isaac a wife?", a: "Eliezer" },
            { q: "Which prophet was called while still in his mother's womb?", a: "Jeremiah" },
            { q: "Who was the only king described as walking with God?", a: "Enoch" },
            { q: "Which gospel was written mainly to Gentiles?", a: "Mark" },
            { q: "In which city did the early believers first get called Christians?", a: "Antioch" },
            { q: "Who wrote 'The Cost of Discipleship' and resisted the Nazis?", a: "Bonhoeffer" },
            { q: "Which psalmist wrote 'The LORD is my shepherd'?", a: "David" },
            { q: "Who was king of Israel when Elijah fled from Jezebel?", a: "Ahab" },
            { q: "Which disciple was a Pharisee who persecuted the church?", a: "Saul" },
            { q: "What river did Naaman wash in to heal of leprosy?", a: "Jordan" }
        ]
    };
    const BIBLE_QUIZ_LEVELS = {
        easy:   { emoji: '\u{1F331}', label: 'Easy',   count: 5, targetWpm: 15, targetAcc: 92, reward: 35 },
        normal: { emoji: '⭐',        label: 'Normal', count: 5, targetWpm: 22, targetAcc: 94, reward: 70 },
        hard:   { emoji: '\u{1F525}',        label: 'Hard',   count: 4, targetWpm: 30, targetAcc: 95, reward: 120 }
    };
    function startBibleQuiz(levelKey) {
        const cfg = BIBLE_QUIZ_LEVELS[levelKey] || BIBLE_QUIZ_LEVELS.easy;
        const pool = (BIBLE_QUIZ[levelKey] || BIBLE_QUIZ.easy).slice();
        // shuffle and take `count` questions
        for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
        const picks = pool.slice(0, Math.min(cfg.count, pool.length));
        // Build multiple-choice options for each pick: correct answer + 3
        // distractors drawn from other questions in the same pool.
        const allAnswers = pool.map(p => p.a);
        const questions = picks.map((p, idx) => {
            const distractors = [];
            while (distractors.length < 3) {
                const cand = allAnswers[Math.floor(Math.random() * allAnswers.length)];
                if (cand !== p.a && !distractors.includes(cand)) distractors.push(cand);
            }
            const options = [p.a].concat(distractors);
            for (let i = options.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [options[i], options[j]] = [options[j], options[i]]; }
            return { q: p.q, a: p.a, options: options };
        });
        window.__bibleState = {
            level: levelKey,
            questions: questions,
            idx: 0,
            score: 0,
            streak: 0,
            bestStreak: 0,
            missed: [],
            answered: false,
        };
        document.addEventListener('keydown', bibleQuizKey);
        hideTypingUI(true);
        renderBibleQuestion();
        showToast(`${cfg.emoji} Bible Quiz — ${cfg.label}: ${questions.length} questions. Tap the correct answer!`, 'success');
    }
    // Show/hide the typing lesson UI; the quiz renders in its own panel.
    function hideTypingUI(hide) {
        const td = document.getElementById('text-display');
        const inp = document.getElementById('input-field');
        const qbox = document.getElementById('bible-qbox');
        if (td) td.classList.toggle('hidden', !!hide);
        if (inp) inp.classList.toggle('hidden', !!hide);
        if (qbox) qbox.classList.add('hidden');
        let panel = document.getElementById('bible-quiz-mode');
        if (!panel) {
            panel = document.createElement('div');
            panel.id = 'bible-quiz-mode';
            const host = document.querySelector('.container') || document.body;
            host.insertBefore(panel, td && td.parentNode ? td : null);
        }
        panel.classList.toggle('hidden', !hide);
    }
    function renderBibleQuestion() {
        const st = window.__bibleState;
        if (!st) return;
        const panel = document.getElementById('bible-quiz-mode');
        if (!panel) return;
        const q = st.questions[st.idx];
        const total = st.questions.length;
        const pct = Math.round((st.idx / total) * 100);
        panel.innerHTML = `
            <div class="bq-progress">
                <div class="bq-progress-bar"><div class="bq-progress-fill" style="width:${pct}%"></div></div>
                <div class="bq-progress-label">Question ${st.idx + 1} / ${total}</div>
            </div>
            <div class="bq-score">
                <span class="chip">🪙 Reward: ${BIBLE_QUIZ_LEVELS[st.level].reward}</span>
                <span class="chip">✅ Correct: ${st.score}</span>
                <span class="chip bq-streak${st.streak >= 2 ? ' hot' : ''}">🔥 Streak: ${st.streak}</span>
            </div>
            <div class="bq-question-card">
                <span class="bq-qnum">📖 Bible Question</span>
                <div class="bq-qtext">${q.q}</div>
            </div>
            <div class="bq-options">
                ${q.options.map((opt, i) => `<button class="bq-option" data-i="${i}"><span class="bq-letter">${String.fromCharCode(65 + i)}</span><span>${opt}</span></button>`).join('')}
            </div>
            <div class="bq-hint">💡 Tip: press <b>A–D</b> or <b>1–4</b> to answer, <b>Enter</b> for next</div>
            <div class="bq-feedback"></div>
            <div class="bq-next-row hidden"><button class="bq-next-btn">${st.idx + 1 >= total ? 'See Results 🎉' : 'Next Question →'}</button></div>`;
        panel.querySelectorAll('.bq-option').forEach(btn => {
            btn.addEventListener('click', () => answerBibleQuestion(parseInt(btn.dataset.i, 10), btn));
        });
        const nextBtn = panel.querySelector('.bq-next-btn');
        if (nextBtn) nextBtn.addEventListener('click', nextBibleQuestion);
    }
    function answerBibleQuestion(i, btn) {
        const st = window.__bibleState;
        if (!st || st.answered) return;
        st.answered = true;
        const panel = document.getElementById('bible-quiz-mode');
        const q = st.questions[st.idx];
        const correct = q.options[i] === q.a;
        panel.querySelectorAll('.bq-option').forEach(b => { b.disabled = true; });
        const fb = panel.querySelector('.bq-feedback');
        if (correct) {
            st.score++;
            st.streak++;
            if (st.streak > st.bestStreak) st.bestStreak = st.streak;
            btn.classList.add('correct');
            const cheers = ['✓ Correct! Well done.', '✓ Amen! Nice knowledge.', '✓ Yes! Keep it up.', "✓ You know your Bible!"];
            fb.textContent = cheers[Math.floor(Math.random() * cheers.length)];
            fb.className = 'bq-feedback good';
            playSuccessSound();
            // streak bonus: 3 base coins, +2 more when on a 3+ streak
            let gain = 3;
            if (st.streak >= 3) { gain += 2; fb.textContent += ` 🔥 Streak x${st.streak}!`; }
            if (typeof coinsAdd === 'function') coinsAdd(gain);
            showToast(`+${gain} 🪙 — nice knowledge!`, 'success');
        } else {
            st.streak = 0;
            st.missed.push(q);
            btn.classList.add('wrong');
            panel.querySelectorAll('.bq-option').forEach(b => {
                if (b.querySelector('span:last-child') && b.querySelector('span:last-child').textContent === q.a) b.classList.add('correct');
            });
            fb.textContent = `✗ Not quite — the answer is "${q.a}".`;
            fb.className = 'bq-feedback bad';
            playFailSound();
            panel.classList.add('bq-shake');
            setTimeout(() => panel.classList.remove('bq-shake'), 450);
        }
        const row = panel.querySelector('.bq-next-row');
        if (row) row.classList.remove('hidden');
        const chip = panel.querySelector('.bq-score');
        if (chip) chip.innerHTML = `<span class="chip">🪙 Reward: ${BIBLE_QUIZ_LEVELS[st.level].reward}</span><span class="chip">✅ Correct: ${st.score}</span><span class="chip bq-streak${st.streak >= 2 ? ' hot' : ''}">🔥 Streak: ${st.streak}</span>`;
    }
    function nextBibleQuestion() {
        const st = window.__bibleState;
        if (!st) return;
        st.idx++;
        if (st.idx >= st.questions.length) { finishBibleQuiz(); return; }
        st.answered = false;
        renderBibleQuestion();
    }
    // Keyboard shortcuts: A-D or 1-4 to answer, Enter/Space for next question.
    function bibleQuizKey(e) {
        const st = window.__bibleState;
        if (!st) return; // listener removes itself when quiz ends
        const panel = document.getElementById('bible-quiz-mode');
        if (!panel || panel.classList.contains('hidden')) return;
        const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
        if (!st.answered) {
            let i = -1;
            if (k >= 'a' && k <= 'd') i = k.charCodeAt(0) - 97;
            else if (k >= '1' && k <= '4') i = parseInt(k, 10) - 1;
            if (i >= 0 && i < st.questions[st.idx].options.length) {
                e.preventDefault();
                const btns = panel.querySelectorAll('.bq-option');
                if (btns[i]) answerBibleQuestion(i, btns[i]);
            }
        } else if (k === 'Enter' || k === ' ') {
            e.preventDefault();
            nextBibleQuestion();
        }
    }
    function finishBibleQuiz() {
        const st = window.__bibleState;
        document.removeEventListener('keydown', bibleQuizKey);
        const cfg = BIBLE_QUIZ_LEVELS[st.level];
        const total = st.questions.length;
        const pct = Math.round((st.score / st.questions.length) * 100);
        const passed = st.score >= Math.ceil(total * 0.6);
        hideTypingUI(false);
        // Record score + award coins/XP like a cleared lesson.
        gameScoreSubmit('bible.' + st.level, st.score);
        if (typeof coinsAdd === 'function') coinsAdd(cfg.reward);
        if (typeof petAddXp === 'function') petAddXp(passed ? 45 : 15);
        // Show the standard results modal with quiz-specific messaging.
        if (resultsTitleEl) {
            resultsTitleEl.textContent = passed ? "Quiz Complete! 🎉" : "Quiz Finished 💪";
            resultsTitleEl.classList.toggle('fail-title', !passed);
        }
        const stars = pct === 100 ? 3 : pct >= 80 ? 2 : passed ? 1 : 0;
        const starTxt = stars ? '⭐'.repeat(stars) : '—';
        if (resultsSummaryEl) resultsSummaryEl.innerHTML =
            `Correct answers: <b>${st.score} / ${total}</b> (${pct}%)<br>${starTxt}` +
            (st.bestStreak >= 2 ? ` &nbsp;·&nbsp; 🔥 Best streak: ${st.bestStreak}` : '') +
            (st.missed.length ? `<br><small>Review: ${st.missed.map(m => `"${m.q}" → ${m.a}`).join('<br>')}</small>` : '');
        if (resultsMessageEl) {
            resultsMessageEl.textContent = passed
                ? `Amen! ${st.level} Bible quiz cleared with ${st.score}/${total} correct. Knowledge grows! 🪙 +${cfg.reward} coins.`
                : `You scored ${st.score}/${total}. Keep studying the Word — try again! You need ${Math.ceil(total * 0.6)} correct to clear.`;
            resultsMessageEl.className = passed ? 'pass' : 'fail';
        }
        if (resultsStarsEl) { resultsStarsEl.innerHTML = ''; resultsStarsEl.style.display = 'none'; }
        if (tryHardBtn) tryHardBtn.classList.add('hidden');
        if (nextLessonBtn) nextLessonBtn.classList.add('hidden');
        if (passed) { buddyCelebrate(); playSuccessSound(); } else { playFailSound(); }
        window.__bibleState = null;
        resultsModal.classList.remove('hidden');
        recordSession(st.score, pct, passed);
    }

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
        <div class="pk-card">
            <div class="pk-head">
                <h3 class="prog-h" style="margin:0">🎯 Top Problem Keys</h3>
                <button class="prog-btn" id="pk-reset-btn" title="Clear your problem-key stats">↺ Reset Problem Keys</button>
            </div>
            <p class="pk-sub">We track the keys you miss most. Practice them below to smooth out your weak spots.</p>
            <div id="pk-chart" class="pk-chart"></div>
            <div id="pk-practice" class="pk-practice"></div>
        </div>
        <div class="pk-card" id="puzzle-card">
            <div class="pk-head">
                <h3 class="prog-h" style="margin:0">🧩 Typing Puzzle</h3>
            </div>
            <p class="pk-sub">Unscramble letters into words as fast as you can! Pick a level — harder puzzles pay more coins and count toward your progress.</p>
            <div class="puzzle-row">
                <button class="puzzle-btn" data-puzzle="easy"><span class="pz-emoji">🌱</span><b>Easy</b><small>5 short words · 🪙 30</small></button>
                <button class="puzzle-btn" data-puzzle="normal"><span class="pz-emoji">⭐</span><b>Normal</b><small>5 medium words · 🪙 60</small></button>
                <button class="puzzle-btn" data-puzzle="hard"><span class="pz-emoji">🔥</span><b>Hard</b><small>4 long words · 🪙 110</small></button>
            </div>
        </div>
        <div class="pk-card" id="bible-quiz-card">
            <div class="pk-head">
                <h3 class="prog-h" style="margin:0">📖 Bible Quiz</h3>
            </div>
            <p class="pk-sub">Answer Bible questions with a tap! Read each question and pick the right answer from 4 choices. Harder quizzes pay more coins.</p>
            <div class="puzzle-row">
                <button class="puzzle-btn" data-bible="easy"><span class="pz-emoji">🌱</span><b>Easy</b><small>5 questions · 🪙 35</small></button>
                <button class="puzzle-btn" data-bible="normal"><span class="pz-emoji">⭐</span><b>Normal</b><small>5 questions · 🪙 70</small></button>
                <button class="puzzle-btn" data-bible="hard"><span class="pz-emoji">🔥</span><b>Hard</b><small>4 questions · 🪙 120</small></button>
            </div>
        </div>
        <h3 class="prog-h">🎮 Best game scores</h3>
        <table class="rp-table"><thead><tr><th>Game</th><th>Best</th></tr></thead>
        <tbody>${gameRows}</tbody></table>
        <div class="seal-wall" id="prog-seal-wall"></div>`;

        renderProblemKeys();
        renderSealWall();
        box.querySelectorAll('.puzzle-btn').forEach(btn => {
            btn.addEventListener('click', () => startTypingPuzzle(btn.dataset.puzzle));
        });
        box.querySelectorAll('[data-bible]').forEach(btn => {
            btn.addEventListener('click', () => startBibleQuiz(btn.dataset.bible));
        });
        const pkr = document.getElementById('pk-reset-btn');
        if (pkr) pkr.addEventListener('click', () => { resetProblemKeys(); const rep0 = document.getElementById('prog-report-btn'); });
        const rep = document.getElementById('prog-report-btn');
        if (rep) rep.addEventListener('click', openProgressReport);
        const prn = document.getElementById('prog-print-btn');
        if (prn) prn.addEventListener('click', openProgressReport);
    }


    // ---------- Top Problem Keys: chart + practice ----------
    function renderProblemKeys() {
        const chart = document.getElementById('pk-chart');
        const prac = document.getElementById('pk-practice');
        if (!chart || !prac) return;
        const entries = Object.entries(problemKeys()).sort((a, b) => b[1] - a[1]);
        const total = entries.reduce((s, e) => s + e[1], 0);
        if (!total) {
            chart.innerHTML = '<div class="pk-empty">No problem keys yet — keep typing and we\'ll learn which keys are tricky for you! 🌱</div>';
            prac.innerHTML = '';
            return;
        }
        const top = entries.slice(0, 10);
        const max = top[0][1];
        chart.innerHTML = top.map(([k, n]) => {
            const pct = Math.round(n / total * 100);
            const hot = n >= max * 0.6;
            return `<div class="pk-col" title="${n} misses">
                <div class="pk-bar${hot ? ' hot' : ''}" style="height:${Math.max(8, n / max * 100)}%"></div>
                <div class="pk-pct">${pct}%</div>
                <div class="pk-key">${k.toUpperCase()}</div>
            </div>`;
        }).join('');
        const keys = top.slice(0, 3).map(e => e[0]);
        prac.innerHTML = `<div class="pk-practice-row">Practice these keys: <span class="pk-keys">${keys.map(k => `<b>${k.toUpperCase()}</b>`).join(' ')}</span>
            <button class="pk-start" id="pk-start-btn">▶ Start Problem Keys Practice</button></div>`;
        const btn = document.getElementById('pk-start-btn');
        if (btn) btn.addEventListener('click', startProblemKeysPractice);
    }

    // ---------- Themes tab: full on-page theme picker ----------
    function renderThemesPage() {
        const box = document.getElementById('home-themes-page');
        if (!box) return;
        const esc = t => String(t).replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));

        const storeOwnedFlag = name => {
            if (name === 'dark') return true; // Midnight is always free
            try {
                if (typeof storeOwned === 'function' && storeOwned('th-' + name)) return true;
                return !!JSON.parse(localStorage.getItem('typing.store.theme.' + name) || 'false');
            } catch (e) { return false; }
        };
        const themeCost = name => {
            const it = STORE_CATALOG.find(x => x.id === 'th-' + name);
            return it ? it.cost : 0;
        };
        const cards = Object.entries(THEMES).map(([id, t]) => {
            const active = id === currentThemeName;
            const locked = t.premium && !storeOwnedFlag(id);
            if (locked) {
                return `<div class="tp-card locked-theme" data-store-go="1">
                    <div class="tp-preview tp-locked-preview">🔒</div>
                    <div class="tp-name">${t.emoji ? t.emoji + ' ' : ''}${esc(t.label || id)}</div>
                    <div class="tp-status">Buy in the Store 🛒 \u00B7 🪙 ${themeCost(id)}</div>
                </div>`;
            }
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
                if (card.dataset.storeGo) {
                    const storeBtn = document.querySelector('.home-nav button[data-tab="store"]');
                    if (storeBtn) storeBtn.click();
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

    // Boot: land on the home screen first (like typing.com) —
    // unless the visitor has no account yet, where the landing page shows instead.
    if (typeof maybeShowLanding === 'function' && !maybeShowLanding()) showHomeScreen();

    // Tom speaks only on click - no auto-greetings on load.
    console.log('Typing trainer initialized.');
});
