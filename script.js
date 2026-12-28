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

// Elo & Spieler-Variablen
let players = JSON.parse(localStorage.getItem('chessClockPlayers')) || [];
players = players.map(p => ({
    wins: 0,
    losses: 0,
    draws: 0,
    ...p
}));
let matchHistory = JSON.parse(localStorage.getItem('chessClockMatchHistory')) || [];
let selectedPlayer1Id = null;
let selectedPlayer2Id = null;
let isEloEnabled = localStorage.getItem('chessClockEloEnabled') !== null
    ? localStorage.getItem('chessClockEloEnabled') === 'true'
    : true;
let matchScored = false;

// Einstellungen laden
let tickVolume = localStorage.getItem('chessClockTickVolume') !== null
    ? parseFloat(localStorage.getItem('chessClockTickVolume'))
    : 0.5;
let clickVolume = localStorage.getItem('chessClockVolume') !== null
    ? parseFloat(localStorage.getItem('chessClockVolume'))
    : 0.5;

let isVibrateEnabled = localStorage.getItem('chessClockVibrate') !== null
    ? localStorage.getItem('chessClockVibrate') === 'true'
    : true;

let currentTheme = localStorage.getItem('chessClockTheme') || 'chess';

let isTickEnabled = localStorage.getItem('chessClockTickSound') !== null
    ? localStorage.getItem('chessClockTickSound') === 'true'
    : true;


function applyTheme(themeName) {
    document.body.classList.remove('theme-wood', 'theme-amoled');
    if (themeName === 'wood') document.body.classList.add('theme-wood');
    if (themeName === 'amoled') document.body.classList.add('theme-amoled');
    localStorage.setItem('chessClockTheme', themeName);
}
applyTheme(currentTheme);

function savePlayers() {
    localStorage.setItem('chessClockPlayers', JSON.stringify(players));
}

function saveMatchHistory() {
    localStorage.setItem('chessClockMatchHistory', JSON.stringify(matchHistory));
}

function getPlayerById(id) {
    return players.find(p => p.id === id) || null;
}

function formatPlayerStats(p) {
    return t('statsShort', {
        wins: p.wins || 0,
        draws: p.draws || 0,
        losses: p.losses || 0
    });
}

function formatSigned(n) {
    return n >= 0 ? `+${n}` : `${n}`;
}

// Klick-Ton & Vibration
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function triggerFeedback() {
    if (isVibrateEnabled && 'vibrate' in navigator) {
        navigator.vibrate(35);
    }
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

function playTickSound() {
    if (tickVolume <= 0) return;
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(950, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(300, audioCtx.currentTime + 0.015);

    const actualTickGain = tickVolume * 0.25;
    gain.gain.setValueAtTime(actualTickGain, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.015);

    osc.connect(gain);
    gain.connect(audioCtx.destination);

    osc.start();
    osc.stop(audioCtx.currentTime + 0.015);
}

function toggleFullscreen() {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {
            alert(t('vollbildNichtUnterstützt'));
        });
    } else if (document.exitFullscreen) {
        document.exitFullscreen();
    }
}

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

function isRatedMatch() {
    return isEloEnabled && selectedPlayer1Id !== null && selectedPlayer2Id !== null;
}

function updateDisplay() {
    document.getElementById('time1').textContent = formatTime(time1);
    document.getElementById('time2').textContent = formatTime(time2);
    document.getElementById('moves1').textContent = t('zug', { count: moves1 });
    document.getElementById('moves2').textContent = t('zug', { count: moves2 });

    const p1Obj = getPlayerById(selectedPlayer1Id);
    const p2Obj = getPlayerById(selectedPlayer2Id);

    document.getElementById('label1').textContent = p1Obj ? `${p1Obj.name} (${p1Obj.elo})` : '';
    document.getElementById('label2').textContent = p2Obj ? `${p2Obj.name} (${p2Obj.elo})` : '';

    const openResultBtn = document.getElementById('openResultBtn');
    openResultBtn.style.display = 'inline-block';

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
            playTickSound();
            if (time1 === 0) handleTimeout(1);
        } else if (activePlayer === 2 && time2 > 0) {
            time2--;
            playTickSound();
            if (time2 === 0) handleTimeout(2);
        }
        updateDisplay();
    }, 1000);
}

function handleTimeout(loserSlot) {
    stopGame();
    if (!matchScored) {
        openResultModal();
    }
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
    document.getElementById('pauseBtn').textContent = isPaused ? t('weiter') : t('pause');
    updateDisplay();
}

function stopGame() {
    clearInterval(timerInterval);
    activePlayer = null;
}

function resetGame() {
    stopGame();
    isPaused = false;
    matchScored = false;
    document.getElementById('pauseBtn').textContent = t('pause');
    time1 = startTime1;
    time2 = startTime2;
    moves1 = 0;
    moves2 = 0;

    document.getElementById('player1').classList.remove('timeout');
    document.getElementById('player2').classList.remove('timeout');
    updateDisplay();
}

// Personen-Menü & Passwort-Logik
const mainMenu = document.getElementById('mainMenu');
const playersMenu = document.getElementById('playersMenu');
const playerStatsModal = document.getElementById('playerStatsModal');
const historyMenu = document.getElementById('historyMenu');
const addPlayerModal = document.getElementById('addPlayerModal');
const deleteConfirmModal = document.getElementById('deleteConfirmModal');
const playMenu = document.getElementById('playMenu');
const customTimeMenu = document.getElementById('customTimeMenu');
const settingsMenu = document.getElementById('settingsMenu');
const choosePersonModal = document.getElementById('choosePersonModal');
const passwordModal = document.getElementById('passwordModal');
const resultModal = document.getElementById('resultModal');
let currentProfilePlayerId = null;
let statsReturnMenu = 'playersMenu';

function renderPlayersList() {
    const containers = [
        { id: 'playersList', returnMenu: 'playersMenu' },
        { id: 'addPlayersList', returnMenu: 'addPlayerModal' }
    ];

    containers.forEach(({ id, returnMenu }) => {
        const list = document.getElementById(id);
        if (!list) return;
        list.innerHTML = '';

        if (players.length === 0) {
            list.innerHTML = `<p class="menu-label">${t('keinePersonen')}</p>`;
            return;
        }

        const sorted = [...players].sort((a, b) => b.elo - a.elo);

        sorted.forEach(p => {
            const card = document.createElement('div');
            card.className = 'player-card';
            const lockIcon = p.password ? '🔒 ' : '';
            card.innerHTML = `
                <div>
                    <strong>${lockIcon}${p.name}</strong>
                    <span class="player-stats">${formatPlayerStats(p)}</span>
                </div>
                <div>
                    <span class="player-elo-badge">${p.elo} Elo</span>
                    ${returnMenu === 'addPlayerModal' ? '<button class="delete-player-btn">✕</button>' : ''}
                </div>
            `;
            card.addEventListener('click', () => openPlayerStats(p.id, returnMenu));
            const deleteBtn = card.querySelector('.delete-player-btn');
            if (deleteBtn) {
                deleteBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    deletePlayer(p.id);
                });
            }
            list.appendChild(card);
        });
    });
}

function openPlayerStats(playerId, returnMenu = 'playersMenu') {
    currentProfilePlayerId = playerId;
    statsReturnMenu = returnMenu;
    renderPlayerStats();
    if (returnMenu === 'addPlayerModal') {
        addPlayerModal.style.display = 'none';
    } else {
        playersMenu.style.display = 'none';
    }
    playerStatsModal.style.display = 'flex';
}

function renderPlayerStats() {
    const p = getPlayerById(currentProfilePlayerId);
    if (!p) return;

    document.getElementById('playerStatsName').textContent = p.name;
    const wins = p.wins || 0;
    const draws = p.draws || 0;
    const losses = p.losses || 0;
    const total = wins + draws + losses;
    const winRate = total > 0 ? Math.round((wins / total) * 100) : 0;

    const box = document.getElementById('playerStatsBox');
    box.innerHTML = `
        <div class="stat-row"><span>${t('eloLabel')}</span><strong>${p.elo}</strong></div>
        <div class="stat-row"><span>${t('siege')}</span><strong>${wins}</strong></div>
        <div class="stat-row"><span>${t('remisLabel')}</span><strong>${draws}</strong></div>
        <div class="stat-row"><span>${t('niederlagen')}</span><strong>${losses}</strong></div>
        <div class="stat-row"><span>${t('partienGesamt')}</span><strong>${total}</strong></div>
        <div class="stat-row"><span>${t('siegquote')}</span><strong>${winRate}%</strong></div>
    `;
}

function renderMatchHistory() {
    const list = document.getElementById('matchHistoryList');
    if (!list) return;
    list.innerHTML = '';

    if (matchHistory.length === 0) {
        list.innerHTML = `<p class="menu-label">${t('noHistory')}</p>`;
        return;
    }

    matchHistory.forEach(entry => {
        const item = document.createElement('div');
        item.className = 'history-item';

        const scoreText = entry.scoreP1 === 1 ? '1:0' : entry.scoreP1 === 0 ? '0:1' : '½:½';
        const mainLine = document.createElement('div');
        if (entry.rated === false) {
            mainLine.textContent = t('historyEntryUnrated', {
                p1: entry.p1Name,
                p2: entry.p2Name,
                score: scoreText
            });
        } else {
            let eloText;
            if (entry.scoreP1 === 1) {
                eloText = formatSigned(entry.diff1);
            } else if (entry.scoreP1 === 0) {
                eloText = formatSigned(entry.diff2);
            } else {
                eloText = `${formatSigned(entry.diff1)} / ${formatSigned(entry.diff2)}`;
            }
            mainLine.textContent = t('historyEntry', {
                p1: entry.p1Name,
                p2: entry.p2Name,
                score: scoreText,
                elo: eloText
            });
        }
        item.appendChild(mainLine);

        const dateLine = document.createElement('div');
        dateLine.className = 'history-date';
        const date = new Date(entry.date);
        if (!isNaN(date)) {
            const lang = getEffectiveLanguage() === 'de' ? 'de-DE' : 'en-US';
            dateLine.textContent = date.toLocaleString(lang, { dateStyle: 'short', timeStyle: 'short' });
        }
        item.appendChild(dateLine);

        list.appendChild(item);
    });
}

let pendingDeleteId = null;

window.deletePlayer = function(id) {
    const person = getPlayerById(id);
    if (!person) return;

    pendingDeleteId = id;
    document.getElementById('deleteConfirmText').textContent = t('wirklichLoeschen', { name: person.name });
    deleteConfirmModal.style.display = 'flex';
};

function performDeletePlayer(id) {
    const person = getPlayerById(id);
    if (!person) return;

    if (person.password) {
        const entered = prompt(t('passwortLoeschen', { name: person.name }));
        if (entered !== person.password) {
            alert(t('falschesPasswort'));
            return;
        }
    }

    players = players.filter(p => p.id !== id);
    if (selectedPlayer1Id === id) selectedPlayer1Id = null;
    if (selectedPlayer2Id === id) selectedPlayer2Id = null;
    savePlayers();
    renderPlayersList();
    updateSelectedPlayerButtons();
}

document.getElementById('confirmDeleteBtn').addEventListener('click', () => {
    const id = pendingDeleteId;
    pendingDeleteId = null;
    deleteConfirmModal.style.display = 'none';
    if (id) performDeletePlayer(id);
});

document.getElementById('cancelDeleteBtn').addEventListener('click', () => {
    pendingDeleteId = null;
    deleteConfirmModal.style.display = 'none';
});

document.getElementById('statsMenuBtn').addEventListener('click', () => {
    renderPlayersList();
    mainMenu.style.display = 'none';
    playersMenu.style.display = 'flex';
});

document.getElementById('personsMenuBtn').addEventListener('click', () => {
    renderPlayersList();
    mainMenu.style.display = 'none';
    addPlayerModal.style.display = 'flex';
});

document.getElementById('backFromAddPlayerBtn').addEventListener('click', () => {
    addPlayerModal.style.display = 'none';
    mainMenu.style.display = 'flex';
});

document.getElementById('historyMenuBtn').addEventListener('click', () => {
    renderMatchHistory();
    mainMenu.style.display = 'none';
    historyMenu.style.display = 'flex';
});

document.getElementById('backFromPlayersBtn').addEventListener('click', () => {
    playersMenu.style.display = 'none';
    mainMenu.style.display = 'flex';
});

document.getElementById('backFromStatsBtn').addEventListener('click', () => {
    playerStatsModal.style.display = 'none';
    renderPlayersList();
    if (statsReturnMenu === 'addPlayerModal') {
        addPlayerModal.style.display = 'flex';
    } else {
        playersMenu.style.display = 'flex';
    }
});

document.getElementById('backFromHistoryBtn').addEventListener('click', () => {
    historyMenu.style.display = 'none';
    mainMenu.style.display = 'flex';
});

document.getElementById('addPlayerBtn').addEventListener('click', () => {
    const nameInput = document.getElementById('newPlayerName');
    const passInput = document.getElementById('newPlayerPass');
    const name = nameInput.value.trim();
    const password = passInput.value;

    if (!name) {
        alert(t('bitteName'));
        return;
    }

    if (players.some(p => p.name.toLowerCase() === name.toLowerCase())) {
        alert(t('nameExistiert'));
        return;
    }

    players.push({
        id: Date.now().toString(),
        name: name,
        password: password,
        elo: 300,
        wins: 0,
        losses: 0,
        draws: 0
    });

    savePlayers();
    nameInput.value = '';
    passInput.value = '';
    renderPlayersList();
});

let choosingForSlot = 1;
let pendingPlayerChoice = null;

function updateSelectedPlayerButtons() {
    const p1 = getPlayerById(selectedPlayer1Id);
    const p2 = getPlayerById(selectedPlayer2Id);

    document.getElementById('selectP1Btn').textContent = p1 ? `${p1.name} (${p1.elo})` : t('gast');
    document.getElementById('selectP2Btn').textContent = p2 ? `${p2.name} (${p2.elo})` : t('gast');
}

function openChoosePersonModal(slot) {
    choosingForSlot = slot;
    document.getElementById('choosePersonTitle').textContent =
        slot === 1 ? t('spieler1Wahlen') : t('spieler2Wahlen');

    const list = document.getElementById('choosePersonList');
    list.innerHTML = '';

    const guestBtn = document.createElement('button');
    guestBtn.className = 'player-card-btn';
    guestBtn.innerHTML = `<span>${t('gastOhneElo')}</span><span>-</span>`;
    guestBtn.onclick = () => {
        if (choosingForSlot === 1) selectedPlayer1Id = null;
        else selectedPlayer2Id = null;
        updateSelectedPlayerButtons();
        choosePersonModal.style.display = 'none';
        playMenu.style.display = 'flex';
    };
    list.appendChild(guestBtn);

    const otherSlotId = slot === 1 ? selectedPlayer2Id : selectedPlayer1Id;

    players.forEach(p => {
        if (p.id === otherSlotId) return;

        const btn = document.createElement('button');
        btn.className = 'player-card-btn';
        const lockIcon = p.password ? '🔒 ' : '';
        btn.innerHTML = `<span>${lockIcon}${p.name}<span class="player-stats">${formatPlayerStats(p)}</span></span><span class="player-elo-badge">${p.elo}</span>`;
        btn.onclick = () => {
            if (p.password) {
                pendingPlayerChoice = p;
                document.getElementById('passwordModalTitle').textContent = t('passwortFuer', { name: p.name });
                document.getElementById('verifyPasswordInput').value = '';
                document.getElementById('passwordErrorMsg').style.display = 'none';
                choosePersonModal.style.display = 'none';
                passwordModal.style.display = 'flex';
            } else {
                assignPlayerToSlot(p.id);
                choosePersonModal.style.display = 'none';
                playMenu.style.display = 'flex';
            }
        };
        list.appendChild(btn);
    });

    playMenu.style.display = 'none';
    choosePersonModal.style.display = 'flex';
}

function assignPlayerToSlot(playerId) {
    if (choosingForSlot === 1) selectedPlayer1Id = playerId;
    else selectedPlayer2Id = playerId;
    updateSelectedPlayerButtons();
}

document.getElementById('selectP1Btn').addEventListener('click', () => openChoosePersonModal(1));
document.getElementById('selectP2Btn').addEventListener('click', () => openChoosePersonModal(2));

document.getElementById('cancelChoosePersonBtn').addEventListener('click', () => {
    choosePersonModal.style.display = 'none';
    playMenu.style.display = 'flex';
});

document.getElementById('confirmPasswordBtn').addEventListener('click', () => {
    const entered = document.getElementById('verifyPasswordInput').value;
    if (pendingPlayerChoice && entered === pendingPlayerChoice.password) {
        assignPlayerToSlot(pendingPlayerChoice.id);
        pendingPlayerChoice = null;
        passwordModal.style.display = 'none';
        playMenu.style.display = 'flex';
    } else {
        document.getElementById('passwordErrorMsg').style.display = 'block';
    }
});

document.getElementById('cancelPasswordBtn').addEventListener('click', () => {
    pendingPlayerChoice = null;
    passwordModal.style.display = 'none';
    choosePersonModal.style.display = 'flex';
});

// Elo-Berechnung & Ergebnis-Fenster
function calculateNewElo(ratingA, ratingB, scoreA) {
    const K = 32;
    const expectedA = 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
    const newRating = Math.round(ratingA + K * (scoreA - expectedA));
    return Math.max(100, newRating);
}

function openResultModal() {
    if (activePlayer && !isPaused) {
        togglePause();
    }

    const p1 = getPlayerById(selectedPlayer1Id);
    const p2 = getPlayerById(selectedPlayer2Id);
    const name1 = p1 ? p1.name : t('gastUnten');
    const name2 = p2 ? p2.name : t('gastOben');

    document.getElementById('winP1Btn').textContent = t('p1Gewinnt', { name: name1 });
    document.getElementById('winP2Btn').textContent = t('p2Gewinnt', { name: name2 });

    document.getElementById('resultButtonsGroup').style.display = matchScored ? 'none' : 'flex';
    if (!matchScored) {
        document.getElementById('eloSummaryBox').style.display = 'none';
        document.getElementById('closeResultBtn').textContent = t('abbrechen');
    }

    resultModal.style.display = 'flex';
}

function processMatchResult(scoreP1) {
    if (matchScored) return;

    const p1 = getPlayerById(selectedPlayer1Id);
    const p2 = getPlayerById(selectedPlayer2Id);
    const rated = isRatedMatch() && p1 && p2;

    const oldElo1 = p1 ? p1.elo : null;
    const oldElo2 = p2 ? p2.elo : null;
    let diff1 = 0;
    let diff2 = 0;

    if (rated) {
        const scoreP2 = 1 - scoreP1;
        p1.elo = calculateNewElo(oldElo1, oldElo2, scoreP1);
        p2.elo = calculateNewElo(oldElo2, oldElo1, scoreP2);
        diff1 = p1.elo - oldElo1;
        diff2 = p2.elo - oldElo2;
    }

    if (p1) {
        if (scoreP1 === 1) p1.wins = (p1.wins || 0) + 1;
        else if (scoreP1 === 0) p1.losses = (p1.losses || 0) + 1;
        else p1.draws = (p1.draws || 0) + 1;
    }
    if (p2) {
        if (scoreP1 === 1) p2.losses = (p2.losses || 0) + 1;
        else if (scoreP1 === 0) p2.wins = (p2.wins || 0) + 1;
        else p2.draws = (p2.draws || 0) + 1;
    }

    const name1 = p1 ? p1.name : t('gastUnten');
    const name2 = p2 ? p2.name : t('gastOben');

    matchHistory.unshift({
        id: Date.now().toString(),
        date: new Date().toISOString(),
        p1Name: name1,
        p2Name: name2,
        scoreP1,
        diff1,
        diff2,
        rated: Boolean(rated)
    });
    saveMatchHistory();
    savePlayers();
    matchScored = true;
    stopGame();
    updateDisplay();
    updateSelectedPlayerButtons();
    renderPlayersList();
    renderMatchHistory();
    if (currentProfilePlayerId) {
        renderPlayerStats();
    }

    const summaryBox = document.getElementById('eloSummaryBox');
    if (rated) {
        summaryBox.innerHTML = `<strong>${t('neueElo')}</strong><br><br>
            ${p1.name}: ${oldElo1} → <strong>${p1.elo}</strong> (${formatSigned(diff1)})<br>
            ${p2.name}: ${oldElo2} → <strong>${p2.elo}</strong> (${formatSigned(diff2)})`;
    } else {
        summaryBox.innerHTML = `<strong>${t('matchSaved')}</strong>`;
    }

    document.getElementById('resultButtonsGroup').style.display = 'none';
    summaryBox.style.display = 'block';
    document.getElementById('closeResultBtn').textContent = t('fertig');
}

document.getElementById('openResultBtn').addEventListener('click', openResultModal);
document.getElementById('winP1Btn').addEventListener('click', () => processMatchResult(1));
document.getElementById('winP2Btn').addEventListener('click', () => processMatchResult(0));
document.getElementById('drawBtn').addEventListener('click', () => processMatchResult(0.5));

document.getElementById('closeResultBtn').addEventListener('click', () => {
    resultModal.style.display = 'none';
    if (matchScored) {
        selectedPlayer1Id = null;
        selectedPlayer2Id = null;
        updateSelectedPlayerButtons();
        resetGame();
        playMenu.style.display = 'none';
        mainMenu.style.display = 'flex';
    }
});

// Navigation, Zeiten & Einstellungen
document.getElementById('playMenuBtn').addEventListener('click', () => {
    updateSelectedPlayerButtons();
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

const eloEnabledToggle = document.getElementById('eloEnabledToggle');
eloEnabledToggle.checked = isEloEnabled;

customTimeBtn.addEventListener('click', () => {
    eloEnabledToggle.checked = isEloEnabled;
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

    const total1 = Math.max(1, p1Min * 60 + p1Sec);
    const total2 = Math.max(1, p2Min * 60 + p2Sec);

    startTime1 = total1;
    startTime2 = total2;

    isEloEnabled = eloEnabledToggle.checked;
    localStorage.setItem('chessClockEloEnabled', isEloEnabled);

    timeOptions.forEach(b => b.classList.remove('selected'));
    customTimeBtn.classList.add('selected');

    const eloStatusText = isEloEnabled ? t('eloAn') : t('eloAus');
    customTimeInfo.textContent = t('customTimeInfoLabel', {
        time1: formatTime(total1),
        time2: formatTime(total2),
        eloStatus: eloStatusText,
    });
    customTimeInfo.style.display = 'block';

    customTimeMenu.style.display = 'none';
    playMenu.style.display = 'flex';
});

document.getElementById('startGameBtn').addEventListener('click', () => {
    resetGame();
    playMenu.style.display = 'none';
});

document.getElementById('backToMenuFromClockBtn').addEventListener('click', () => {
    selectedPlayer1Id = null;
    selectedPlayer2Id = null;
    updateSelectedPlayerButtons();
    resetGame();
    playMenu.style.display = 'none';
    mainMenu.style.display = 'flex';
});

// Einstellungen: Lautstärke, Vibration, Theme, Vollbild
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
const vibrateToggle = document.getElementById('vibrateToggle');
vibrateToggle.checked = isVibrateEnabled;
vibrateToggle.addEventListener('change', (e) => {
    isVibrateEnabled = e.target.checked;
    localStorage.setItem('chessClockVibrate', isVibrateEnabled);
    if (isVibrateEnabled && 'vibrate' in navigator) {
        navigator.vibrate(40);
    }
});

const tickVolumeSlider = document.getElementById('tickVolumeSlider');
const tickVolumeValue = document.getElementById('tickVolumeValue');
if (tickVolumeSlider && tickVolumeValue) {
    const initialTickPercent = Math.round(tickVolume * 100);
    tickVolumeSlider.value = initialTickPercent;
    tickVolumeValue.textContent = `${initialTickPercent}%`;

    tickVolumeSlider.addEventListener('input', (e) => {
        const percent = parseInt(e.target.value, 10);
        tickVolume = percent / 100;
        tickVolumeValue.textContent = `${percent}%`;
        localStorage.setItem('chessClockTickVolume', tickVolume);
    });
}

const testTickBtn = document.getElementById('testTickBtn');
if (testTickBtn) {
    testTickBtn.addEventListener('click', () => {
        playTickSound();
    });
}

const themeSelect = document.getElementById('themeSelect');
themeSelect.value = currentTheme;
themeSelect.addEventListener('change', (e) => {
    applyTheme(e.target.value);
});
document.getElementById('fullscreenBtn').addEventListener('click', toggleFullscreen);
document.getElementById('quickFullscreenBtn').addEventListener('click', toggleFullscreen);
// Initialisierung
updateDisplay();

// Sprache initialisieren
const languageSelect = document.getElementById('languageSelect');
if (languageSelect) {
    languageSelect.value = currentLanguage;
    languageSelect.addEventListener('change', (e) => {
        setLanguage(e.target.value);
    });
}
applyLanguage();