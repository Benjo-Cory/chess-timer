let startTime1 = 600;
let startTime2 = 600;
let time1 = 600;
let time2 = 600;
let moves1 = 0;
let moves2 = 0;
let activePlayer = null;
let timerInterval = null;
let isPaused = false;
let wakeLock = null;

// Gespeicherte Einstellungen laden
let clickVolume = localStorage.getItem('chessClockVolume') !== null
    ? parseFloat(localStorage.getItem('chessClockVolume'))
    : 0.5;

let isVibrateEnabled = localStorage.getItem('chessClockVibrate') !== null
    ? localStorage.getItem('chessClockVibrate') === 'true'
    : true;

let currentTheme = localStorage.getItem('chessClockTheme') || 'chess';

// Theme sofort anwenden
function applyTheme(themeName) {
    document.body.classList.remove('theme-wood', 'theme-amoled');
    if (themeName === 'wood') document.body.classList.add('theme-wood');
    if (themeName === 'amoled') document.body.classList.add('theme-amoled');
    localStorage.setItem('chessClockTheme', themeName);
}
applyTheme(currentTheme);

// Klick-Ton & Vibration
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function triggerFeedback() {
    // Vibration (funktioniert auf Android-Smartphones)
    if (isVibrateEnabled && 'vibrate' in navigator) {
        navigator.vibrate(35);
    }

    // Klick-Ton
    if (clickVolume <= 0) return;
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(600, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(120, audioCtx.currentTime + 0.03);

    const actualGain = clickVolume * 0.6;
    gain.gain.setValueAtTime(actualGain, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.03);

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start();
    osc.stop(audioCtx.currentTime + 0.03);
}

// Vollbildmodus umschalten
function toggleFullscreen() {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {
            alert('Vollbild wird von diesem Browser nicht unterstützt.');
        });
    } else {
        if (document.exitFullscreen) {
            document.exitFullscreen();
        }
    }
}

// Bildschirm anlassen
async function keepScreenAwake() {
    try {
        if ('wakeLock' in navigator && !wakeLock) {
            wakeLock = await navigator.wakeLock.request('screen');
        }
    } catch (err) {
        console.log('Wake Lock nicht verfügbar');
    }
}

function formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function updateDisplay() {
    document.getElementById('time1').textContent = formatTime(time1);
    document.getElementById('time2').textContent = formatTime(time2);
    document.getElementById('moves1').textContent = `Züge: ${moves1}`;
    document.getElementById('moves2').textContent = `Züge: ${moves2}`;

    const p1 = document.getElementById('player1');
    const p2 = document.getElementById('player2');

    p1.classList.toggle('active', activePlayer === 1 && !isPaused);
    p2.classList.toggle('active', activePlayer === 2 && !isPaused);

    if (time1 === 0) p1.classList.add('timeout');
    if (time2 === 0) p2.classList.add('timeout');
}

function startTimer() {
    if (timerInterval) clearInterval(timerInterval);
    keepScreenAwake();

    timerInterval = setInterval(() => {
        if (isPaused || !activePlayer) return;

        if (activePlayer === 1 && time1 > 0) {
            time1--;
            if (time1 === 0) stopGame();
        } else if (activePlayer === 2 && time2 > 0) {
            time2--;
            if (time2 === 0) stopGame();
        }
        updateDisplay();
    }, 1000);
}

function switchTurn(clickedPlayer) {
    if (time1 === 0 || time2 === 0) return;

    if (activePlayer === null) {
        triggerFeedback();
        activePlayer = clickedPlayer === 1 ? 2 : 1;
        isPaused = false;
        startTimer();
    } else if (activePlayer === clickedPlayer && !isPaused) {
        triggerFeedback();
        if (clickedPlayer === 1) moves1++;
        if (clickedPlayer === 2) moves2++;
        activePlayer = clickedPlayer === 1 ? 2 : 1;
    }
    updateDisplay();
}

function togglePause() {
    if (!activePlayer || time1 === 0 || time2 === 0) return;
    isPaused = !isPaused;
    document.getElementById('pauseBtn').textContent = isPaused ? 'Weiter' : 'Pause';
    updateDisplay();
}

function stopGame() {
    clearInterval(timerInterval);
    activePlayer = null;
}

function resetGame() {
    stopGame();
    isPaused = false;
    document.getElementById('pauseBtn').textContent = 'Pause';
    time1 = startTime1;
    time2 = startTime2;
    moves1 = 0;
    moves2 = 0;

    document.getElementById('player1').classList.remove('timeout');
    document.getElementById('player2').classList.remove('timeout');
    updateDisplay();
}

// Menüs & Navigation
const mainMenu = document.getElementById('mainMenu');
const playMenu = document.getElementById('playMenu');
const customTimeMenu = document.getElementById('customTimeMenu');
const settingsMenu = document.getElementById('settingsMenu');

document.getElementById('playMenuBtn').addEventListener('click', () => {
    mainMenu.style.display = 'none';
    playMenu.style.display = 'flex';
});

document.getElementById('settingsMenuBtn').addEventListener('click', () => {
    mainMenu.style.display = 'none';
    settingsMenu.style.display = 'flex';
});

document.getElementById('backToMainBtn').addEventListener('click', () => {
    playMenu.style.display = 'none';
    mainMenu.style.display = 'flex';
});

document.getElementById('backFromSettingsBtn').addEventListener('click', () => {
    settingsMenu.style.display = 'none';
    mainMenu.style.display = 'flex';
});

// Spielzeit-Auswahl (Presets)
const timeOptions = document.querySelectorAll('.time-option[data-seconds]');
const customTimeBtn = document.getElementById('customTimeBtn');
const customTimeInfo = document.getElementById('customTimeInfo');

timeOptions.forEach(btn => {
    btn.addEventListener('click', () => {
        timeOptions.forEach(b => b.classList.remove('selected'));
        customTimeBtn.classList.remove('selected');
        btn.classList.add('selected');

        const secs = parseInt(btn.dataset.seconds, 10);
        startTime1 = secs;
        startTime2 = secs;
        customTimeInfo.style.display = 'none';
    });
});

// Wunschzeit-Menü (Zahnrad)
customTimeBtn.addEventListener('click', () => {
    playMenu.style.display = 'none';
    customTimeMenu.style.display = 'flex';
});

document.getElementById('backFromCustomBtn').addEventListener('click', () => {
    customTimeMenu.style.display = 'none';
    playMenu.style.display = 'flex';
});

document.getElementById('saveCustomTimeBtn').addEventListener('click', () => {
    const p1Min = parseInt(document.getElementById('p1Min').value, 10) || 0;
    const p1Sec = parseInt(document.getElementById('p1Sec').value, 10) || 0;
    const p2Min = parseInt(document.getElementById('p2Min').value, 10) || 0;
    const p2Sec = parseInt(document.getElementById('p2Sec').value, 10) || 0;

    const total1 = Math.max(1, p1Min * 60 + p1Sec); // Mindestens 1 Sekunde
    const total2 = Math.max(1, p2Min * 60 + p2Sec);

    startTime1 = total1;
    startTime2 = total2;

    timeOptions.forEach(b => b.classList.remove('selected'));
    customTimeBtn.classList.add('selected');

    customTimeInfo.textContent = `Wunschzeit: Unten ${formatTime(total1)} | Oben ${formatTime(total2)}`;
    customTimeInfo.style.display = 'block';

    customTimeMenu.style.display = 'none';
    playMenu.style.display = 'flex';
});

document.getElementById('startGameBtn').addEventListener('click', () => {
    resetGame();
    playMenu.style.display = 'none';
});

document.getElementById('backToMenuFromClockBtn').addEventListener('click', () => {
    resetGame();
    playMenu.style.display = 'none';
    mainMenu.style.display = 'flex';
});

// Einstellungen: Lautstärke
const volumeSlider = document.getElementById('volumeSlider');
const volumeValue = document.getElementById('volumeValue');
volumeSlider.value = Math.round(clickVolume * 100);
volumeValue.textContent = `${Math.round(clickVolume * 100)}%`;

volumeSlider.addEventListener('input', (e) => {
    const percent = parseInt(e.target.value, 10);
    clickVolume = percent / 100;
    volumeValue.textContent = `${percent}%`;
    localStorage.setItem('chessClockVolume', clickVolume);
});

document.getElementById('testSoundBtn').addEventListener('click', () => {
    triggerFeedback();
});

// Einstellungen: Vibration
const vibrateToggle = document.getElementById('vibrateToggle');
vibrateToggle.checked = isVibrateEnabled;
vibrateToggle.addEventListener('change', (e) => {
    isVibrateEnabled = e.target.checked;
    localStorage.setItem('chessClockVibrate', isVibrateEnabled);
    if (isVibrateEnabled && 'vibrate' in navigator) {
        navigator.vibrate(40);
    }
});

// Einstellungen: Theme
const themeSelect = document.getElementById('themeSelect');
themeSelect.value = currentTheme;
themeSelect.addEventListener('change', (e) => {
    applyTheme(e.target.value);
});

// Einstellungen & Steuerleiste: Vollbild
document.getElementById('fullscreenBtn').addEventListener('click', toggleFullscreen);
document.getElementById('quickFullscreenBtn').addEventListener('click', toggleFullscreen);

// Startanzeige initialisieren
updateDisplay();
