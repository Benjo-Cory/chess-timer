// Schachuhr: Zeitmessung, Zugwechsel, Persistenz und Fortsetzen nach Reload

import { state, GAME_STATE_KEY } from './state.js';
import { getPlayerById, formatClockTime, formatPlayerName, playerNameWithStreakHtml } from './core.js';
import { triggerFeedback, playTickSound, playLowTimeSound } from './audio.js';
import { hooks } from './hooks.js';
import { t } from '../i18n.js';

let lastTimerTick = 0;
let persistTickCounter = 0;
let wakeLock = null;

export function isRatedMatch() {
    return state.isEloEnabled && state.selectedPlayer1Id !== null && state.selectedPlayer2Id !== null;
}

export async function keepScreenAwake() {
    try {
        if ('wakeLock' in navigator && !wakeLock) {
            wakeLock = await navigator.wakeLock.request('screen');
        }
    } catch {
        // Wake Lock nicht verfügbar – Bildschirm bleibt regulär an.
    }
}

export function updateColorIndicators() {
    const apply = (el, color) => {
        if (!el) return;
        if (!color) {
            el.style.display = 'none';
            el.className = 'color-indicator';
            el.textContent = '';
            return;
        }
        el.style.display = 'flex';
        el.className = `color-indicator ${color}`;
        el.textContent = '♚';
    };
    apply(document.getElementById('color1'), state.player1Color);
    apply(document.getElementById('color2'), state.player2Color);
}

export function updateDisplay() {
    const time1El = document.getElementById('time1');
    const time2El = document.getElementById('time2');
    if (time1El) time1El.textContent = formatClockTime(state.time1);
    if (time2El) time2El.textContent = formatClockTime(state.time2);
    const oppTime1 = document.getElementById('oppTime1');
    const oppTime2 = document.getElementById('oppTime2');
    if (oppTime1) oppTime1.textContent = formatClockTime(state.time2);
    if (oppTime2) oppTime2.textContent = formatClockTime(state.time1);
    const moves1El = document.getElementById('moves1');
    const moves2El = document.getElementById('moves2');
    if (moves1El) moves1El.textContent = t('zug', { count: state.moves1 });
    if (moves2El) moves2El.textContent = t('zug', { count: state.moves2 });

    const p1Obj = getPlayerById(state.selectedPlayer1Id);
    const p2Obj = getPlayerById(state.selectedPlayer2Id);

    const label1 = document.getElementById('label1');
    const label2 = document.getElementById('label2');
    if (label1) label1.innerHTML = p1Obj ? `${playerNameWithStreakHtml(p1Obj)} (${p1Obj.elo})` : '';
    if (label2) label2.innerHTML = p2Obj ? `${playerNameWithStreakHtml(p2Obj)} (${p2Obj.elo})` : '';

    const resignBtn1 = document.getElementById('resignP1Btn');
    const resignBtn2 = document.getElementById('resignP2Btn');
    const resignLabel1 = p1Obj ? t('aufgebenFuer', { name: formatPlayerName(p1Obj) }) : t('aufgeben');
    const resignLabel2 = p2Obj ? t('aufgebenFuer', { name: formatPlayerName(p2Obj) }) : t('aufgeben');
    if (resignBtn1 && resignBtn1.getAttribute('aria-label') !== resignLabel1) {
        resignBtn1.setAttribute('aria-label', resignLabel1);
    }
    if (resignBtn2 && resignBtn2.getAttribute('aria-label') !== resignLabel2) {
        resignBtn2.setAttribute('aria-label', resignLabel2);
    }

    const openResultBtn = document.getElementById('openResultBtn');
    if (openResultBtn) openResultBtn.style.display = 'inline-block';

    const p1 = document.getElementById('player1');
    const p2 = document.getElementById('player2');
    if (!p1 || !p2) return;

    p1.classList.toggle('active', state.activePlayer === 1 && !state.isPaused);
    p2.classList.toggle('active', state.activePlayer === 2 && !state.isPaused);

    if (state.time1 === 0) p1.classList.add('timeout');
    if (state.time2 === 0) p2.classList.add('timeout');

    p1.classList.toggle('low-time', state.time1 > 0 && state.time1 < 10);
    p2.classList.toggle('low-time', state.time2 > 0 && state.time2 < 10);

    p1.setAttribute('aria-label', `${t('spieler1')}: ${formatClockTime(state.time1)}`);
    p2.setAttribute('aria-label', `${t('spieler2')}: ${formatClockTime(state.time2)}`);

    updateColorIndicators();
}

export function applyTimerElapsed() {
    const now = performance.now();
    const elapsed = Math.max(0, (now - lastTimerTick) / 1000);
    lastTimerTick = now;

    if (state.isPaused || !state.activePlayer) return false;
    state.gameElapsedSeconds += elapsed;
    state.currentTurnElapsedSeconds += elapsed;

    if (state.activePlayer === 1 && state.time1 > 0) {
        const prev = state.time1;
        state.time1 = Math.max(0, state.time1 - elapsed);
        if (Math.ceil(prev) !== Math.ceil(state.time1)) {
            if (state.time1 > 0 && state.time1 <= 10 && state.isLowTimeSoundEnabled) {
                playLowTimeSound();
            } else if (state.isTickEnabled) {
                playTickSound();
            }
        }
        if (state.time1 <= 0) {
            state.time1 = 0;
            updateDisplay();
            handleTimeout(1);
            return true;
        }
    } else if (state.activePlayer === 2 && state.time2 > 0) {
        const prev = state.time2;
        state.time2 = Math.max(0, state.time2 - elapsed);
        if (Math.ceil(prev) !== Math.ceil(state.time2)) {
            if (state.time2 > 0 && state.time2 <= 10 && state.isLowTimeSoundEnabled) {
                playLowTimeSound();
            } else if (state.isTickEnabled) {
                playTickSound();
            }
        }
        if (state.time2 <= 0) {
            state.time2 = 0;
            updateDisplay();
            handleTimeout(2);
            return true;
        }
    }
    return false;
}

export function startTimer() {
    if (state.timerInterval) clearInterval(state.timerInterval);
    keepScreenAwake();
    lastTimerTick = performance.now();

    state.timerInterval = setInterval(() => {
        if (applyTimerElapsed()) return;
        updateDisplay();
        persistTickCounter++;
        if (persistTickCounter >= 20) {
            persistTickCounter = 0;
            persistGameState();
        }
    }, 50);
}

export function persistGameState() {
    if (!state.activePlayer || state.matchScored || state.time1 <= 0 || state.time2 <= 0) {
        localStorage.removeItem(GAME_STATE_KEY);
        return;
    }
    localStorage.setItem(GAME_STATE_KEY, JSON.stringify({
        time1: state.time1,
        time2: state.time2,
        startTime1: state.startTime1,
        startTime2: state.startTime2,
        moves1: state.moves1,
        moves2: state.moves2,
        activePlayer: state.activePlayer,
        player1Color: state.player1Color,
        player2Color: state.player2Color,
        isPaused: state.isPaused,
        selectedPlayer1Id: state.selectedPlayer1Id,
        selectedPlayer2Id: state.selectedPlayer2Id,
        activeTournamentMatchId: state.activeTournamentMatchId,
        currentIncrementSeconds: state.currentIncrementSeconds,
        gameElapsedSeconds: state.gameElapsedSeconds,
        currentTurnElapsedSeconds: state.currentTurnElapsedSeconds,
        moveLog: state.moveLog,
        savedAt: Date.now()
    }));
}

export function handleTimeout(loserSlot) {
    stopGame();
    if (!state.matchScored) {
        hooks.openResultModal?.();
    }
}

export function switchTurn(clickedPlayer) {
    if (state.activePlayer && applyTimerElapsed()) return;
    if (state.time1 === 0 || state.time2 === 0) return;

    if (state.activePlayer === null) {
        triggerFeedback();
        // Ohne Münzwurf: Wer zuerst tippt, spielt Weiß; der Gegner spielt Schwarz.
        // Ein vorab ausgelostes Ergebnis bleibt erhalten.
        if (!state.player1Color && !state.player2Color) {
            state.player1Color = clickedPlayer === 1 ? 'white' : 'black';
            state.player2Color = clickedPlayer === 1 ? 'black' : 'white';
        }
        state.activePlayer = clickedPlayer === 1 ? 2 : 1;
        state.isPaused = false;
        state.currentTurnElapsedSeconds = 0;
        startTimer();
    } else if (state.activePlayer === clickedPlayer && !state.isPaused) {
        triggerFeedback();
        if (clickedPlayer === 1) state.moves1++;
        if (clickedPlayer === 2) state.moves2++;
        state.moveLog.push({
            player: clickedPlayer,
            moveNumber: clickedPlayer === 1 ? state.moves1 : state.moves2,
            seconds: Math.max(0, state.currentTurnElapsedSeconds)
        });
        state.currentTurnElapsedSeconds = 0;
        if (state.currentIncrementSeconds > 0) {
            if (clickedPlayer === 1) state.time1 += state.currentIncrementSeconds;
            else state.time2 += state.currentIncrementSeconds;
        }
        state.activePlayer = clickedPlayer === 1 ? 2 : 1;
    }
    updateDisplay();
    persistGameState();
}

export function togglePause() {
    if (!state.activePlayer || state.time1 === 0 || state.time2 === 0) return;
    if (!state.isPaused && applyTimerElapsed()) return;
    state.isPaused = !state.isPaused;
    const pauseBtn = document.getElementById('pauseBtn');
    if (pauseBtn) pauseBtn.textContent = state.isPaused ? t('weiter') : t('pause');
    updateDisplay();
    persistGameState();
}

export function stopGame() {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
    state.activePlayer = null;
    localStorage.removeItem(GAME_STATE_KEY);
}

export function resetGame() {
    stopGame();
    state.isPaused = false;
    state.matchScored = false;
    state.gameElapsedSeconds = 0;
    state.currentTurnElapsedSeconds = 0;
    state.moveLog = [];
    const pauseBtn = document.getElementById('pauseBtn');
    if (pauseBtn) pauseBtn.textContent = t('pause');
    state.time1 = state.startTime1;
    state.time2 = state.startTime2;
    state.moves1 = 0;
    state.moves2 = 0;
    state.player1Color = null;
    state.player2Color = null;
    state.coinTossWhite = null;
    hooks.refreshCoinToss?.();

    document.getElementById('player1')?.classList.remove('timeout');
    document.getElementById('player2')?.classList.remove('timeout');
    updateDisplay();
}

// Laufende Partie fortsetzen
export function initResumeGamePrompt() {
    let saved = null;
    try {
        saved = JSON.parse(localStorage.getItem(GAME_STATE_KEY) || 'null');
    } catch (err) {
        saved = null;
    }
    if (!saved || !saved.activePlayer || saved.time1 <= 0 || saved.time2 <= 0) {
        localStorage.removeItem(GAME_STATE_KEY);
        return;
    }
    state.pendingResumeState = saved;
    const p1 = getPlayerById(saved.selectedPlayer1Id);
    const p2 = getPlayerById(saved.selectedPlayer2Id);
    const info = document.getElementById('resumeGameInfo');
    if (info) {
        info.textContent = t('laufendePartieInfo', {
            p1: p1 ? formatPlayerName(p1) : t('gastUnten'),
            p2: p2 ? formatPlayerName(p2) : t('gastOben'),
            time1: formatClockTime(saved.time1),
            time2: formatClockTime(saved.time2)
        });
    }
    const modal = document.getElementById('resumeGameModal');
    if (modal) modal.style.display = 'flex';
}

function resumeSavedGame() {
    const s = state.pendingResumeState;
    if (!s) return;
    let resumedTime1 = s.time1;
    let resumedTime2 = s.time2;
    if (!s.isPaused && s.savedAt) {
        const away = Math.max(0, (Date.now() - s.savedAt) / 1000);
        if (s.activePlayer === 1) resumedTime1 = Math.max(0, resumedTime1 - away);
        else resumedTime2 = Math.max(0, resumedTime2 - away);
    }
    state.time1 = resumedTime1;
    state.time2 = resumedTime2;
    state.startTime1 = s.startTime1;
    state.startTime2 = s.startTime2;
    state.moves1 = s.moves1 || 0;
    state.moves2 = s.moves2 || 0;
    state.activePlayer = s.activePlayer;
    state.player1Color = s.player1Color || null;
    state.player2Color = s.player2Color || null;
    state.isPaused = Boolean(s.isPaused);
    state.selectedPlayer1Id = s.selectedPlayer1Id ?? null;
    state.selectedPlayer2Id = s.selectedPlayer2Id ?? null;
    state.activeTournamentMatchId = s.activeTournamentMatchId || null;
    state.currentIncrementSeconds = s.currentIncrementSeconds || 0;
    state.gameElapsedSeconds = s.gameElapsedSeconds || 0;
    state.currentTurnElapsedSeconds = s.currentTurnElapsedSeconds || 0;
    state.moveLog = Array.isArray(s.moveLog) ? s.moveLog : [];
    state.matchScored = false;
    const pauseBtn = document.getElementById('pauseBtn');
    if (pauseBtn) pauseBtn.textContent = state.isPaused ? t('weiter') : t('pause');
    hooks.updateSelectedPlayerButtons?.();
    updateDisplay();
    document.getElementById('resumeGameModal').style.display = 'none';
    document.getElementById('mainMenu').style.display = 'none';
    state.pendingResumeState = null;
    if (state.time1 <= 0 || state.time2 <= 0) {
        handleTimeout(state.time1 <= 0 ? 1 : 2);
        return;
    }
    keepScreenAwake();
    if (!state.isPaused) startTimer();
}

function discardSavedGame() {
    state.pendingResumeState = null;
    localStorage.removeItem(GAME_STATE_KEY);
    document.getElementById('resumeGameModal').style.display = 'none';
}

function bindClock(el, slot) {
    if (!el) return;
    el.addEventListener('click', (e) => {
        // Aufgeben-Button auf der Uhr ist kein Zug
        if (e.target && e.target.closest && e.target.closest('.resign-btn')) return;
        switchTurn(slot);
    });
    el.addEventListener('keydown', (e) => {
        // Tastendrücke auf dem Aufgeben-Button nicht als Zug werten
        if (e.target !== el) return;
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            switchTurn(slot);
        }
    });
}

export function initTimer() {
    bindClock(document.getElementById('player1'), 1);
    bindClock(document.getElementById('player2'), 2);
    document.getElementById('pauseBtn')?.addEventListener('click', togglePause);
    document.getElementById('resetGameBtn')?.addEventListener('click', resetGame);
    document.getElementById('resumeGameBtn')?.addEventListener('click', resumeSavedGame);
    document.getElementById('discardResumeBtn')?.addEventListener('click', discardSavedGame);

    window.addEventListener('pagehide', () => {
        if (state.activePlayer) {
            if (!state.isPaused) applyTimerElapsed();
            persistGameState();
        }
    });

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden' && state.activePlayer) {
            if (!state.isPaused) applyTimerElapsed();
            persistGameState();
        }
    });

    initResumeGamePrompt();
}
