// Minispiele: Menü und Brett-Koordinaten-Trainer

import { getAllSquares, pickRandomSquare, isLightSquare } from './logic/coords.js';
import { getEffectiveLanguage, t } from '../i18n.js';

const TOTAL_TARGETS = 20;
const BEST_KEY = 'chessClockCoordsBestMs';

let boardBuilt = false;
let roundActive = false;
let targetSquare = null;
let hits = 0;
let mistakes = 0;
let roundStart = 0;
let timerInterval = null;
let feedbackTimeouts = new Set();

function readBestMs() {
    const raw = localStorage.getItem(BEST_KEY);
    if (raw === null) return null;
    const value = parseFloat(raw);
    return Number.isFinite(value) && value > 0 ? value : null;
}

function saveBestMs(ms) {
    try {
        localStorage.setItem(BEST_KEY, String(ms));
    } catch (err) {
        // Speicher nicht verfügbar: Bestzeit gilt nur für diese Sitzung
    }
}

function formatSeconds(seconds) {
    const fixed = Math.max(0, seconds).toFixed(1);
    return t('koordinatenSekunden', {
        seconds: getEffectiveLanguage() === 'de' ? fixed.replace('.', ',') : fixed
    });
}

function renderBestTime() {
    const el = document.getElementById('coordsBest');
    if (!el) return;
    const best = readBestMs();
    el.textContent = best !== null
        ? t('koordinatenBestzeit', { time: formatSeconds(best / 1000) })
        : t('koordinatenKeineBestzeit');
}

function updateStats() {
    const progress = document.getElementById('coordsProgress');
    const time = document.getElementById('coordsTime');
    const mistakesEl = document.getElementById('coordsMistakes');
    if (progress) progress.textContent = `${hits} / ${TOTAL_TARGETS}`;
    if (mistakesEl) mistakesEl.textContent = String(mistakes);
    if (time) {
        const ms = roundActive && roundStart ? performance.now() - roundStart : 0;
        time.textContent = formatSeconds(ms / 1000);
    }
}

function updateLiveTime() {
    const time = document.getElementById('coordsTime');
    if (!time || !roundActive || !roundStart) return;
    time.textContent = formatSeconds((performance.now() - roundStart) / 1000);
}

function clearFeedbackTimers() {
    feedbackTimeouts.forEach(id => clearTimeout(id));
    feedbackTimeouts.clear();
}

function stopRoundTimer() {
    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
    }
}

function clearBoardFeedback() {
    document.querySelectorAll('#coordsBoard .coords-square').forEach(btn => {
        btn.classList.remove('correct', 'wrong');
    });
}

function resetTrainerToIdle() {
    roundActive = false;
    stopRoundTimer();
    clearFeedbackTimers();
    clearBoardFeedback();
    hits = 0;
    mistakes = 0;
    targetSquare = null;
    roundStart = 0;

    const targetEl = document.getElementById('coordsTarget');
    const statusEl = document.getElementById('coordsStatus');
    const startBtn = document.getElementById('coordsStartBtn');
    const againBtn = document.getElementById('coordsAgainBtn');
    if (targetEl) targetEl.textContent = '–';
    if (statusEl) statusEl.textContent = t('koordinatenBereit');
    if (startBtn) startBtn.style.display = '';
    if (againBtn) againBtn.style.display = 'none';
    updateStats();
    renderBestTime();
}

function startRound() {
    stopRoundTimer();
    clearFeedbackTimers();
    clearBoardFeedback();
    roundActive = true;
    hits = 0;
    mistakes = 0;
    targetSquare = pickRandomSquare();
    roundStart = performance.now();

    const targetEl = document.getElementById('coordsTarget');
    const statusEl = document.getElementById('coordsStatus');
    const startBtn = document.getElementById('coordsStartBtn');
    const againBtn = document.getElementById('coordsAgainBtn');
    if (targetEl) targetEl.textContent = targetSquare;
    if (statusEl) statusEl.textContent = t('koordinatenFinde');
    if (startBtn) startBtn.style.display = 'none';
    if (againBtn) againBtn.style.display = 'none';
    updateStats();
    timerInterval = setInterval(updateLiveTime, 100);
}

function finishRound() {
    roundActive = false;
    stopRoundTimer();
    const elapsedMs = Math.max(1, performance.now() - roundStart);
    totalFinished(elapsedMs);
}

function totalFinished(elapsedMs) {
    const best = readBestMs();
    if (best === null || elapsedMs < best) {
        saveBestMs(elapsedMs);
    }
    const average = elapsedMs / 1000 / TOTAL_TARGETS;
    const targetEl = document.getElementById('coordsTarget');
    const statusEl = document.getElementById('coordsStatus');
    const timeEl = document.getElementById('coordsTime');
    const againBtn = document.getElementById('coordsAgainBtn');
    const startBtn = document.getElementById('coordsStartBtn');
    if (targetEl) targetEl.textContent = '✓';
    if (statusEl) {
        statusEl.textContent = t('koordinatenFertig', {
            total: TOTAL_TARGETS,
            time: formatSeconds(elapsedMs / 1000),
            average: formatSeconds(average),
            mistakes
        });
    }
    if (startBtn) startBtn.style.display = 'none';
    if (againBtn) againBtn.style.display = '';
    updateStats();
    if (timeEl) timeEl.textContent = formatSeconds(elapsedMs / 1000);
    renderBestTime();
}

function flashSquare(btn, className) {
    btn.classList.remove('correct', 'wrong');
    btn.classList.add(className);
    const id = setTimeout(() => {
        btn.classList.remove(className);
        feedbackTimeouts.delete(id);
    }, 260);
    feedbackTimeouts.add(id);
}

function handleSquarePick(square, btn) {
    if (!roundActive || !targetSquare) return;
    if (square === targetSquare) {
        flashSquare(btn, 'correct');
        hits += 1;
        if (hits >= TOTAL_TARGETS) {
            updateStats();
            finishRound();
            return;
        }
        targetSquare = pickRandomSquare(targetSquare);
        const targetEl = document.getElementById('coordsTarget');
        if (targetEl) targetEl.textContent = targetSquare;
        updateStats();
    } else {
        mistakes += 1;
        flashSquare(btn, 'wrong');
        updateStats();
    }
}

function buildBoard() {
    if (boardBuilt) return;
    const board = document.getElementById('coordsBoard');
    if (!board) return;
    board.innerHTML = '';
    getAllSquares().forEach(square => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `coords-square ${isLightSquare(square) ? 'light' : 'dark'}`;
        btn.dataset.square = square;
        btn.setAttribute('aria-label', t('koordinatenFeldLabel', { square }));
        btn.addEventListener('click', () => handleSquarePick(square, btn));
        board.appendChild(btn);
    });
    boardBuilt = true;
}

function openTrainer() {
    buildBoard();
    const board = document.getElementById('coordsBoard');
    if (board) board.setAttribute('aria-label', t('koordinatenBoardLabel'));
    resetTrainerToIdle();
    document.getElementById('minigamesMenu').style.display = 'none';
    document.getElementById('coordsTrainerModal').style.display = 'flex';
}

function closeTrainer() {
    roundActive = false;
    stopRoundTimer();
    clearFeedbackTimers();
    clearBoardFeedback();
    document.getElementById('coordsTrainerModal').style.display = 'none';
    document.getElementById('minigamesMenu').style.display = 'flex';
}

export function initMinigames() {
    document.getElementById('minigamesMenuBtn')?.addEventListener('click', () => {
        document.getElementById('mainMenu').style.display = 'none';
        document.getElementById('minigamesMenu').style.display = 'flex';
    });

    document.getElementById('backFromMinigamesBtn')?.addEventListener('click', () => {
        document.getElementById('minigamesMenu').style.display = 'none';
        document.getElementById('mainMenu').style.display = 'flex';
    });

    document.getElementById('coordsTrainerBtn')?.addEventListener('click', openTrainer);
    document.getElementById('backFromCoordsTrainerBtn')?.addEventListener('click', closeTrainer);
    document.getElementById('coordsStartBtn')?.addEventListener('click', startRound);
    document.getElementById('coordsAgainBtn')?.addEventListener('click', startRound);

    buildBoard();
}
