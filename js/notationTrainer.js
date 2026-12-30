// Notations-Trainer: Züge in Schachnotation lesen und auf dem Brett nachspielen

import { getAllSquares, isLightSquare } from './logic/coords.js';
import {
    createTask,
    moveToSan,
    getPieceName,
    PIECE_SYMBOLS
} from './logic/notation.js';
import { getEffectiveLanguage, t } from '../i18n.js';
import { hooks } from './hooks.js';

const TOTAL_TASKS = 10;
const BEST_KEY_PREFIX = 'chessClockNotationBestMs_';
const DIFFICULTIES = ['easy', 'medium', 'hard'];

let currentDifficulty = 'easy';
let phase = 'idle'; // 'idle' | 'active' | 'done'
let locked = false;
let currentTask = null;
let selectedSquare = null;
let solved = 0;
let mistakes = 0;
let roundStart = 0;
let lastElapsedMs = 0;
let timerInterval = null;
let nextTaskTimeout = null;
let feedbackTimeouts = new Set();

function bestKey(difficulty = currentDifficulty) {
    return BEST_KEY_PREFIX + difficulty;
}

function readBestMs(difficulty = currentDifficulty) {
    try {
        const raw = localStorage.getItem(bestKey(difficulty));
        if (raw === null) return null;
        const value = parseFloat(raw);
        return Number.isFinite(value) && value > 0 ? value : null;
    } catch (err) {
        return null;
    }
}

function saveBestMs(ms, difficulty = currentDifficulty) {
    try {
        localStorage.setItem(bestKey(difficulty), String(ms));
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

function updateDifficultyButtons() {
    document.querySelectorAll('#notationTrainerModal .notation-diff-btn').forEach(btn => {
        const active = btn.dataset.difficulty === currentDifficulty;
        btn.classList.toggle('selected', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
}

function updateBest() {
    const el = document.getElementById('notationBest');
    if (!el) return;
    const best = readBestMs();
    el.textContent = best !== null
        ? t('koordinatenBestzeit', { time: formatSeconds(best / 1000) })
        : t('koordinatenKeineBestzeit');
}

function updateStats() {
    const progress = document.getElementById('notationProgress');
    const time = document.getElementById('notationTime');
    const mistakesEl = document.getElementById('notationMistakes');
    if (progress) progress.textContent = `${solved} / ${TOTAL_TASKS}`;
    if (mistakesEl) mistakesEl.textContent = String(mistakes);
    if (time) {
        const ms = phase === 'active' && roundStart
            ? performance.now() - roundStart
            : lastElapsedMs;
        time.textContent = formatSeconds(ms / 1000);
    }
}

function updateLiveTime() {
    const time = document.getElementById('notationTime');
    if (!time || phase !== 'active' || !roundStart) return;
    time.textContent = formatSeconds((performance.now() - roundStart) / 1000);
}

function renderStatus() {
    const promptEl = document.getElementById('notationPrompt');
    const hintEl = document.getElementById('notationHint');
    const statusEl = document.getElementById('notationStatus');
    if (!promptEl || !hintEl || !statusEl) return;

    if (phase === 'active' && currentTask) {
        promptEl.textContent = moveToSan(currentTask.board, currentTask.move, getEffectiveLanguage());
        hintEl.textContent = currentTask.move.castle
            ? t('notationTippRochade')
            : t('notationTippAllgemein');
        const turn = currentTask.color === 'w'
            ? t('notationWeissAmZug')
            : t('notationSchwarzAmZug');
        statusEl.textContent = t('notationZugStatus', {
            n: Math.min(TOTAL_TASKS, solved + 1),
            total: TOTAL_TASKS,
            turn
        });
    } else if (phase === 'done') {
        promptEl.textContent = '✓';
        hintEl.textContent = '';
        statusEl.textContent = t('notationFertig', {
            total: TOTAL_TASKS,
            time: formatSeconds(lastElapsedMs / 1000),
            average: formatSeconds(lastElapsedMs / 1000 / TOTAL_TASKS),
            mistakes
        });
    } else {
        promptEl.textContent = '–';
        hintEl.textContent = t('notationTippAllgemein');
        statusEl.textContent = t('notationBereit');
    }
}

function updateActionButtons() {
    const startBtn = document.getElementById('notationStartBtn');
    const againBtn = document.getElementById('notationAgainBtn');
    if (startBtn) startBtn.style.display = phase === 'idle' ? '' : 'none';
    if (againBtn) againBtn.style.display = phase === 'done' ? '' : 'none';
}

function clearFeedbackTimers() {
    feedbackTimeouts.forEach(id => clearTimeout(id));
    feedbackTimeouts.clear();
    if (nextTaskTimeout) {
        clearTimeout(nextTaskTimeout);
        nextTaskTimeout = null;
    }
}

function stopRoundTimer() {
    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
    }
}

function buildBoard() {
    const boardEl = document.getElementById('notationBoard');
    if (!boardEl || boardEl.dataset.built === 'true') return;
    boardEl.innerHTML = '';
    getAllSquares().forEach(square => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `coords-square notation-square ${isLightSquare(square) ? 'light' : 'dark'}`;
        btn.dataset.square = square;
        btn.addEventListener('click', () => handleSquareClick(square, btn));
        boardEl.appendChild(btn);
    });
    boardEl.dataset.built = 'true';
}

function renderBoard() {
    buildBoard();
    const boardEl = document.getElementById('notationBoard');
    if (!boardEl) return;
    const pieces = currentTask && phase !== 'idle' ? currentTask.board.pieces : {};
    const lang = getEffectiveLanguage();
    boardEl.querySelectorAll('.notation-square').forEach(btn => {
        const square = btn.dataset.square;
        const piece = pieces[square];
        btn.classList.remove('has-piece', 'piece-w', 'piece-b', 'selected', 'correct', 'wrong');
        if (piece) {
            btn.textContent = PIECE_SYMBOLS[piece.type];
            btn.classList.add('has-piece', piece.color === 'w' ? 'piece-w' : 'piece-b');
        } else {
            btn.textContent = '';
        }
        btn.setAttribute(
            'aria-label',
            piece
                ? `${t('koordinatenFeldLabel', { square })}, ${getPieceName(piece, lang)}`
                : `${t('koordinatenFeldLabel', { square })}, ${t('notationLeer')}`
        );
    });
    if (selectedSquare) {
        const sel = boardEl.querySelector(`.notation-square[data-square="${selectedSquare}"]`);
        if (sel) sel.classList.add('selected');
    }
}

function flashSquare(btn, className, duration = 260) {
    if (!btn) return;
    btn.classList.remove('correct', 'wrong');
    btn.classList.add(className);
    const id = setTimeout(() => {
        btn.classList.remove(className);
        feedbackTimeouts.delete(id);
    }, duration);
    feedbackTimeouts.add(id);
}

function clearSelection() {
    selectedSquare = null;
    document.querySelectorAll('#notationBoard .notation-square.selected').forEach(el => {
        el.classList.remove('selected');
    });
}

function handleSquareClick(square, btn) {
    if (phase !== 'active' || locked || !currentTask) return;
    const move = currentTask.move;

    if (!selectedSquare) {
        if (square === move.from) {
            selectedSquare = square;
            btn.classList.add('selected');
        } else {
            mistakes += 1;
            flashSquare(btn, 'wrong');
            updateStats();
        }
        return;
    }

    if (square === selectedSquare) {
        clearSelection();
        return;
    }

    if (square === move.to) {
        const fromBtn = document.querySelector(
            `#notationBoard .notation-square[data-square="${move.from}"]`
        );
        if (fromBtn) {
            fromBtn.classList.remove('selected');
            flashSquare(fromBtn, 'correct', 420);
        }
        flashSquare(btn, 'correct', 420);
        selectedSquare = null;
        solved += 1;
        updateStats();
        locked = true;
        nextTaskTimeout = setTimeout(() => {
            nextTaskTimeout = null;
            locked = false;
            if (solved >= TOTAL_TASKS) {
                finishRound();
            } else {
                loadNextTask();
            }
        }, 340);
        return;
    }

    mistakes += 1;
    flashSquare(btn, 'wrong');
    updateStats();
}

function loadNextTask() {
    currentTask = createTask(currentDifficulty);
    clearSelection();
    renderBoard();
    renderStatus();
    updateBest();
    updateStats();
}

function startRound() {
    stopRoundTimer();
    clearFeedbackTimers();
    locked = false;
    phase = 'active';
    solved = 0;
    mistakes = 0;
    lastElapsedMs = 0;
    roundStart = performance.now();
    currentTask = createTask(currentDifficulty);
    selectedSquare = null;
    renderBoard();
    renderStatus();
    updateBest();
    updateStats();
    updateActionButtons();
    timerInterval = setInterval(updateLiveTime, 100);
}

function finishRound() {
    stopRoundTimer();
    phase = 'done';
    locked = false;
    lastElapsedMs = Math.max(1, performance.now() - roundStart);
    const best = readBestMs();
    if (best === null || lastElapsedMs < best) {
        saveBestMs(lastElapsedMs);
    }
    renderStatus();
    updateBest();
    updateStats();
    updateActionButtons();
    document.getElementById('notationAgainBtn')?.focus({ preventScroll: true });
}

function resetToIdle() {
    stopRoundTimer();
    clearFeedbackTimers();
    locked = false;
    phase = 'idle';
    currentTask = null;
    selectedSquare = null;
    solved = 0;
    mistakes = 0;
    roundStart = 0;
    lastElapsedMs = 0;
    renderBoard();
    renderStatus();
    updateBest();
    updateStats();
    updateActionButtons();
    updateDifficultyButtons();
}

function openTrainer() {
    resetToIdle();
    document.getElementById('minigamesMenu').style.display = 'none';
    document.getElementById('notationTrainerModal').style.display = 'flex';
}

function closeTrainer() {
    stopRoundTimer();
    clearFeedbackTimers();
    locked = false;
    phase = 'idle';
    currentTask = null;
    selectedSquare = null;
    document.getElementById('notationTrainerModal').style.display = 'none';
    document.getElementById('minigamesMenu').style.display = 'flex';
}

function setDifficulty(difficulty) {
    if (!DIFFICULTIES.includes(difficulty) || difficulty === currentDifficulty) return;
    currentDifficulty = difficulty;
    resetToIdle();
}

function refreshTexts() {
    const boardEl = document.getElementById('notationBoard');
    if (boardEl) boardEl.setAttribute('aria-label', t('koordinatenBoardLabel'));
    const diffGroup = document.querySelector('#notationTrainerModal .notation-difficulty');
    if (diffGroup) diffGroup.setAttribute('aria-label', t('notationStufeLabel'));
    renderBoard();
    renderStatus();
    updateBest();
}

export function initNotationTrainer() {
    hooks.refreshNotationTrainer = refreshTexts;

    document.getElementById('notationTrainerBtn')?.addEventListener('click', openTrainer);
    document.getElementById('backFromNotationTrainerBtn')?.addEventListener('click', closeTrainer);
    document.getElementById('notationStartBtn')?.addEventListener('click', startRound);
    document.getElementById('notationAgainBtn')?.addEventListener('click', startRound);
    document.querySelectorAll('#notationTrainerModal .notation-diff-btn').forEach(btn => {
        btn.addEventListener('click', () => setDifficulty(btn.dataset.difficulty));
    });

    refreshTexts();
    resetToIdle();
}
