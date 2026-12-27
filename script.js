let time1 = 600;
let time2 = 600;
let moves1 = 0;
let moves2 = 0;
let selectedSeconds = 600;
let activePlayer = null;
let timerInterval = null;
let isPaused = false;
let wakeLock = null;

// Lautstärke aus dem Speicher laden (Standard: 0.5 = 50%)
let clickVolume = localStorage.getItem('chessClockVolume') !== null
    ? parseFloat(localStorage.getItem('chessClockVolume'))
    : 0.5;

// Erzeugt einen kurzen, mechanischen Klickton
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function playClickSound() {
    if (clickVolume <= 0) return; // Stumm bei 0%

    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(600, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(120, audioCtx.currentTime + 0.03);

    // Maximale Lautstärke auf 0.6 skalieren, damit es bei 100% nicht übersteuert
    const actualGain = clickVolume * 0.6;
    gain.gain.setValueAtTime(actualGain, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.03);

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start();
    osc.stop(audioCtx.currentTime + 0.03);
}

// Verhindert, dass der Handy-Bildschirm ausgeht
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
        playClickSound();
        activePlayer = clickedPlayer === 1 ? 2 : 1;
        isPaused = false;
        startTimer();
    } else if (activePlayer === clickedPlayer && !isPaused) {
        playClickSound();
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
    time1 = selectedSeconds;
    time2 = selectedSeconds;
    moves1 = 0;
    moves2 = 0;

    document.getElementById('player1').classList.remove('timeout');
    document.getElementById('player2').classList.remove('timeout');
    updateDisplay();
}

// Menüs & Navigation
const mainMenu = document.getElementById('mainMenu');
const playMenu = document.getElementById('playMenu');
const settingsMenu = document.getElementById('settingsMenu');

const playMenuBtn = document.getElementById('playMenuBtn');
const settingsMenuBtn = document.getElementById('settingsMenuBtn');
const backToMainBtn = document.getElementById('backToMainBtn');
const backFromSettingsBtn = document.getElementById('backFromSettingsBtn');
const startGameBtn = document.getElementById('startGameBtn');
const backToMenuFromClockBtn = document.getElementById('backToMenuFromClockBtn');
const timeOptions = document.querySelectorAll('.time-option');

// Lautstärke-Steuerung
const volumeSlider = document.getElementById('volumeSlider');
const volumeValue = document.getElementById('volumeValue');
const testSoundBtn = document.getElementById('testSoundBtn');

if (volumeSlider && volumeValue) {
    const initialPercent = Math.round(clickVolume * 100);
    volumeSlider.value = initialPercent;
    volumeValue.textContent = `${initialPercent}%`;

    volumeSlider.addEventListener('input', (e) => {
        const percent = parseInt(e.target.value, 10);
        clickVolume = percent / 100;
        volumeValue.textContent = `${percent}%`;
        localStorage.setItem('chessClockVolume', clickVolume);
    });
}

if (testSoundBtn) {
    testSoundBtn.addEventListener('click', () => {
        playClickSound();
    });
}

if (playMenuBtn) {
    playMenuBtn.addEventListener('click', () => {
        mainMenu.style.display = 'none';
        playMenu.style.display = 'flex';
    });
}

if (settingsMenuBtn) {
    settingsMenuBtn.addEventListener('click', () => {
        mainMenu.style.display = 'none';
        settingsMenu.style.display = 'flex';
    });
}

if (backToMainBtn) {
    backToMainBtn.addEventListener('click', () => {
        playMenu.style.display = 'none';
        mainMenu.style.display = 'flex';
    });
}

if (backFromSettingsBtn) {
    backFromSettingsBtn.addEventListener('click', () => {
        settingsMenu.style.display = 'none';
        mainMenu.style.display = 'flex';
    });
}

// Zeitauswahl
timeOptions.forEach(btn => {
    btn.addEventListener('click', () => {
        timeOptions.forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        selectedSeconds = parseInt(btn.dataset.seconds, 10);
    });
});

if (startGameBtn) {
    startGameBtn.addEventListener('click', () => {
        resetGame();
        playMenu.style.display = 'none';
    });
}

if (backToMenuFromClockBtn) {
    backToMenuFromClockBtn.addEventListener('click', () => {
        resetGame();
        playMenu.style.display = 'none';
        mainMenu.style.display = 'flex';
    });
}

// Startanzeige initialisieren
updateDisplay();
