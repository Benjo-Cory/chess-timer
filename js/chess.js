// Lokales Schachspiel für zwei Personen an einem Gerät (mit Schachuhr, ohne Netz)
// Das Vorbereitungsmenü (Spieler, Elo, Münzwurf, Spielzeit) teilt sich das Spiel mit dem Timer.

import { state } from './state.js';
import { getPlayerById, formatPlayerName, formatClockTime } from './core.js';
import { isLightSquare } from './logic/coords.js';
import {
    createInitialState,
    getLegalMovesFrom,
    applyMove,
    getGameStatus,
    positionKey,
    moveToSan,
    findKing
} from './logic/chess.js';
import { getPieceName, PIECE_SYMBOLS } from './logic/notation.js';
import { playTickSound, playLowTimeSound } from './audio.js';
import { getEffectiveLanguage, t } from '../i18n.js';
import { hooks } from './hooks.js';

const FILE_LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

let game = createInitialState();
let history = []; // { before, move }
let positionCounts = new Map();
let selectedSquare = null;
let targetMoves = new Map(); // Zielfeld -> legale Züge
let lastMove = null;
let flipped = false;
let pendingPromotion = null; // { from, to, moves }
let movePopTimer = null; // entfernt die .chess-move-pop Klasse nach der Animation
let currentStatus = null;
let matchStart = 0;
let matchEnd = 0;

// Schachuhr: Es läuft immer die Uhr des Spielers am Zug
let clockInterval = null;
let clockRunning = false;
let clockLastTick = 0;
let timeoutLoserSlot = null; // 1 | 2, sobald die Uhr eines Spielers abgelaufen ist

function resetPositionState() {
    game = createInitialState();
    history = [];
    positionCounts = new Map();
    positionCounts.set(positionKey(game), 1);
    selectedSquare = null;
    targetMoves = new Map();
    lastMove = null;
    pendingPromotion = null;
}

function computeStatus() {
    const key = positionKey(game);
    const threefold = (positionCounts.get(key) || 0) >= 3;
    currentStatus = getGameStatus(game, { threefold });
    return currentStatus;
}

function p1IsWhite() {
    return state.player1Color !== 'black';
}

function slotForColor(color) {
    const whiteSlot = p1IsWhite() ? 1 : 2;
    if (color === 'w') return whiteSlot;
    return whiteSlot === 1 ? 2 : 1;
}

function slotName(slot) {
    const player = getPlayerById(slot === 1 ? state.selectedPlayer1Id : state.selectedPlayer2Id);
    if (player) return formatPlayerName(player);
    return slot === 1 ? t('gastUnten') : t('gastOben');
}

function slotColorLabel(slot) {
    const color = slot === 1 ? state.player1Color : state.player2Color;
    return color === 'black' ? t('schachSchwarz') : t('schachWeiss');
}

function getTime(slot) {
    return slot === 1 ? state.time1 : state.time2;
}

function setTime(slot, value) {
    if (slot === 1) state.time1 = value;
    else state.time2 = value;
}

function isGameOver() {
    return timeoutLoserSlot !== null || Boolean(currentStatus && currentStatus.over);
}

function updateElapsed() {
    if (matchStart > 0) {
        const end = matchEnd > 0 ? matchEnd : performance.now();
        state.gameElapsedSeconds = Math.max(0, (end - matchStart) / 1000);
    }
}

function resultOptionsForGame() {
    if (timeoutLoserSlot !== null) {
        const winnerSlot = timeoutLoserSlot === 1 ? 2 : 1;
        return { presetWinner: `p${winnerSlot}`, hintKey: 'schachZeitHinweis' };
    }
    if (currentStatus && currentStatus.over) {
        if (currentStatus.reason === 'checkmate') {
            return {
                presetWinner: `p${slotForColor(currentStatus.result)}`,
                hintKey: 'schachMattHinweis'
            };
        }
        return { presetDraw: true, hintKey: 'schachRemisHinweis' };
    }
    return {};
}

function openChessResult(options = null) {
    if (state.matchScored) return;
    updateElapsed();
    hooks.openResultModal?.(options || resultOptionsForGame());
}

function renderClocks() {
    const active = clockRunning && !isGameOver();
    const turnSlot = slotForColor(game.turn);
    [1, 2].forEach((slot) => {
        const box = document.getElementById(`chessClock${slot}`);
        const timeEl = document.getElementById(`chessTime${slot}`);
        const nameEl = document.getElementById(`chessClockName${slot}`);
        if (!box || !timeEl) return;

        const seconds = getTime(slot);
        const timeText = formatClockTime(seconds);
        if (timeEl.textContent !== timeText) timeEl.textContent = timeText;

        const name = slotName(slot);
        const colorLabel = slotColorLabel(slot);
        if (nameEl) {
            const nameText = `${name} · ${colorLabel}`;
            if (nameEl.textContent !== nameText) nameEl.textContent = nameText;
        }

        const lostOnTime = timeoutLoserSlot === slot;
        box.classList.toggle('active', active && turnSlot === slot);
        box.classList.toggle('low-time', !isGameOver() && seconds > 0 && seconds < 10);
        box.classList.toggle('timeout', lostOnTime);
        box.setAttribute('aria-label', `${name} (${colorLabel}): ${timeText}`);
    });
}

function stopChessClock() {
    if (clockInterval !== null) {
        clearInterval(clockInterval);
        clockInterval = null;
    }
    clockRunning = false;
}

function startChessClock() {
    stopChessClock();
    if (state.matchScored || isGameOver()) return;
    clockRunning = true;
    clockLastTick = performance.now();
    clockInterval = setInterval(() => {
        applyChessClockElapsed();
    }, 50);
}

function handleChessTimeout(loserSlot) {
    if (state.matchScored) return;
    setTime(loserSlot, 0);
    stopChessClock();
    timeoutLoserSlot = loserSlot;
    matchEnd = performance.now();
    updateElapsed();
    if (pendingPromotion) {
        pendingPromotion = null;
        hidePromotionModal();
    }
    clearSelection();
    renderAll();
    openChessResult(resultOptionsForGame());
}

function applyChessClockElapsed() {
    if (!clockRunning) return false;
    const now = performance.now();
    const elapsed = Math.max(0, (now - clockLastTick) / 1000);
    clockLastTick = now;
    if (elapsed <= 0 || timeoutLoserSlot !== null || state.matchScored) return false;

    const slot = slotForColor(game.turn);
    const prev = getTime(slot);
    const next = Math.max(0, prev - elapsed);
    setTime(slot, next);

    if (Math.ceil(prev) !== Math.ceil(next)) {
        if (next > 0 && next <= 10 && state.isLowTimeSoundEnabled) {
            playLowTimeSound();
        } else if (state.isTickEnabled) {
            playTickSound();
        }
    }

    if (next <= 0) {
        handleChessTimeout(slot);
        return true;
    }
    renderClocks();
    return false;
}

function buildBoard() {
    const boardEl = document.getElementById('chessBoard');
    if (!boardEl) return;
    boardEl.innerHTML = '';
    const ranks = flipped ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
    const files = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
    for (const rank of ranks) {
        for (const file of files) {
            const square = FILE_LETTERS[file] + rank;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = `coords-square chess-square ${isLightSquare(square) ? 'light' : 'dark'}`;
            btn.dataset.square = square;
            btn.addEventListener('click', () => handleSquareClick(square));
            boardEl.appendChild(btn);
        }
    }
}

function renderBoard() {
    const boardEl = document.getElementById('chessBoard');
    if (!boardEl) return;
    const lang = getEffectiveLanguage();
    const kingSquare = currentStatus && currentStatus.inCheck
        ? findKing(game, game.turn)
        : null;
    boardEl.querySelectorAll('.chess-square').forEach(btn => {
        const square = btn.dataset.square;
        const piece = game.pieces[square];
        const moves = targetMoves.get(square);
        btn.classList.remove(
            'piece-w', 'piece-b', 'selected',
            'legal-move', 'legal-capture', 'last-move', 'in-check'
        );
        if (piece) {
            btn.textContent = PIECE_SYMBOLS[piece.type];
            btn.classList.add(piece.color === 'w' ? 'piece-w' : 'piece-b');
        } else {
            btn.textContent = '';
        }
        if (selectedSquare === square) btn.classList.add('selected');
        if (lastMove && (square === lastMove.from || square === lastMove.to)) {
            btn.classList.add('last-move');
        }
        if (kingSquare === square) btn.classList.add('in-check');
        if (moves && moves.length) {
            btn.classList.add(moves[0].capture ? 'legal-capture' : 'legal-move');
        }
        let label = piece
            ? `${t('koordinatenFeldLabel', { square })}, ${getPieceName(piece, lang)}`
            : `${t('koordinatenFeldLabel', { square })}, ${t('notationLeer')}`;
        if (selectedSquare === square) {
            label += `, ${t('schachAusgewaehlt')}`;
        } else if (moves && moves.length) {
            label += `, ${t('schachZugMoeglich')}`;
        }
        btn.setAttribute('aria-label', label);
    });
}

/* Markiert die Felder des letzten Zugs kurz mit einem Pop (rein visuell, keine Logikänderung) */
function clearMovePop() {
    if (movePopTimer) {
        clearTimeout(movePopTimer);
        movePopTimer = null;
    }
    document.querySelectorAll('.chess-square.chess-move-pop').forEach((btn) => {
        btn.classList.remove('chess-move-pop');
    });
}

function highlightMoveSquares() {
    clearMovePop();
    const boardEl = document.getElementById('chessBoard');
    if (!boardEl || !lastMove) return;
    boardEl.querySelectorAll('.chess-square').forEach((btn) => {
        if (btn.dataset.square === lastMove.from || btn.dataset.square === lastMove.to) {
            btn.classList.add('chess-move-pop');
        }
    });
    movePopTimer = setTimeout(clearMovePop, 250);
}

function renderStatus() {
    const el = document.getElementById('chessStatus');
    if (!el || !currentStatus) return;
    el.classList.remove('check', 'over', 'clickable');
    let over = false;
    if (timeoutLoserSlot !== null) {
        over = true;
        el.classList.add('over');
        const winnerSlot = timeoutLoserSlot === 1 ? 2 : 1;
        el.textContent = t('schachZeitAbgelaufen', { name: slotName(winnerSlot) });
    } else if (currentStatus.over) {
        over = true;
        el.classList.add('over');
        if (currentStatus.reason === 'checkmate') {
            const winner = currentStatus.result === 'w' ? t('schachWeiss') : t('schachSchwarz');
            el.textContent = t('schachSchachmatt', { winner });
        } else if (currentStatus.reason === 'stalemate') {
            el.textContent = t('schachPatt');
        } else if (currentStatus.reason === 'fifty-move') {
            el.textContent = t('schachRemis50');
        } else if (currentStatus.reason === 'insufficient-material') {
            el.textContent = t('schachRemisMaterial');
        } else if (currentStatus.reason === 'threefold') {
            el.textContent = t('schachRemisWiederholung');
        } else {
            el.textContent = t('schachRemis');
        }
    } else {
        const base = game.turn === 'w' ? t('schachStatusWeiss') : t('schachStatusSchwarz');
        if (currentStatus.inCheck) {
            el.classList.add('check');
            el.textContent = `${base} · ${t('schachSchach')}`;
        } else {
            el.textContent = base;
        }
    }

    // Nach abgebrochenem Ergebnisdialog lässt sich das Ergebnis über die Statuszeile wieder öffnen
    if (over && !state.matchScored) {
        el.classList.add('clickable');
        el.setAttribute('role', 'button');
        el.setAttribute('tabindex', '0');
        el.setAttribute('title', t('schachErgebnisOeffnen'));
    } else {
        el.removeAttribute('role');
        el.removeAttribute('tabindex');
        el.removeAttribute('title');
    }
}

function updatePlayersLine() {
    const el = document.getElementById('chessPlayers');
    if (!el) return;
    const white = getPlayerById(p1IsWhite() ? state.selectedPlayer1Id : state.selectedPlayer2Id);
    const black = getPlayerById(p1IsWhite() ? state.selectedPlayer2Id : state.selectedPlayer1Id);
    const nameFor = (p) => (p ? `${formatPlayerName(p)} (${p.elo})` : t('gast'));
    let text = t('schachSpielerZeile', { white: nameFor(white), black: nameFor(black) });
    if (!(state.isEloEnabled && white && black)) {
        text += ` · ${t('eloAus')}`;
    }
    el.textContent = text;
}

function renderMoves() {
    const el = document.getElementById('chessMoves');
    if (!el) return;
    el.innerHTML = '';
    if (!history.length) {
        const empty = document.createElement('span');
        empty.className = 'chess-moves-empty';
        empty.textContent = t('schachKeineZuege');
        el.appendChild(empty);
        return;
    }
    const lang = getEffectiveLanguage();
    for (let i = 0; i < history.length; i += 2) {
        const row = document.createElement('div');
        row.className = 'chess-move-pair';
        const num = document.createElement('span');
        num.className = 'chess-move-num';
        num.textContent = `${i / 2 + 1}.`;
        row.appendChild(num);
        const white = document.createElement('span');
        white.textContent = moveToSan(history[i].before, history[i].move, lang);
        row.appendChild(white);
        const black = document.createElement('span');
        if (history[i + 1]) {
            black.textContent = moveToSan(history[i + 1].before, history[i + 1].move, lang);
        }
        row.appendChild(black);
        el.appendChild(row);
    }
    el.scrollTop = el.scrollHeight;
}

function updateControls() {
    const undoBtn = document.getElementById('chessUndoBtn');
    if (undoBtn) {
        undoBtn.disabled = history.length === 0 || state.matchScored || timeoutLoserSlot !== null;
    }
}

function renderAll() {
    computeStatus();
    renderBoard();
    renderClocks();
    renderStatus();
    renderMoves();
    updateControls();
}

function clearSelection() {
    selectedSquare = null;
    targetMoves = new Map();
}

function selectSquare(square) {
    selectedSquare = square;
    targetMoves = new Map();
    for (const move of getLegalMovesFrom(game, square)) {
        const list = targetMoves.get(move.to) || [];
        list.push(move);
        targetMoves.set(move.to, list);
    }
    renderBoard();
}

function hidePromotionModal() {
    const modal = document.getElementById('chessPromotionModal');
    if (modal) modal.style.display = 'none';
}

function openPromotion(moves) {
    pendingPromotion = { from: moves[0].from, to: moves[0].to, moves };
    const modal = document.getElementById('chessPromotionModal');
    if (!modal) return;
    modal.querySelectorAll('.chess-promo-btn').forEach(btn => {
        btn.classList.toggle('piece-w', game.turn === 'w');
        btn.classList.toggle('piece-b', game.turn === 'b');
    });
    modal.style.display = 'flex';
}

function cancelPromotion() {
    pendingPromotion = null;
    hidePromotionModal();
    clearSelection();
    renderBoard();
}

function choosePromotion(type) {
    if (!pendingPromotion) return;
    const move = pendingPromotion.moves.find(m => m.promotion === type);
    if (!move) return;
    pendingPromotion = null;
    hidePromotionModal();
    makeMove(move);
}

function makeMove(move) {
    if (state.matchScored) return;
    if (applyChessClockElapsed()) return;

    const moverSlot = slotForColor(game.turn);
    const before = game;
    game = applyMove(before, move);
    history.push({ before, move });
    lastMove = { from: move.from, to: move.to };
    const key = positionKey(game);
    positionCounts.set(key, (positionCounts.get(key) || 0) + 1);
    if (state.currentIncrementSeconds > 0) {
        setTime(moverSlot, getTime(moverSlot) + state.currentIncrementSeconds);
    }
    pendingPromotion = null;
    hidePromotionModal();
    clearSelection();
    renderAll();
    highlightMoveSquares();

    // Partieende automatisch erkennen und zur Wertung vorlegen:
    // Matt -> Sieger vorausgewählt, Remis (Patt, 50 Züge, Material, Wiederholung) -> Remis vorausgewählt
    if (isGameOver()) {
        stopChessClock();
        matchEnd = performance.now();
        updateElapsed();
        renderClocks();
        openChessResult(resultOptionsForGame());
    } else {
        clockLastTick = performance.now();
        renderClocks();
    }
}

function undoMove() {
    if (state.matchScored || timeoutLoserSlot !== null || !history.length || pendingPromotion) return;
    const currentKey = positionKey(game);
    const remaining = (positionCounts.get(currentKey) || 1) - 1;
    if (remaining <= 0) positionCounts.delete(currentKey);
    else positionCounts.set(currentKey, remaining);
    const record = history.pop();
    game = record.before;
    const previous = history[history.length - 1];
    lastMove = previous ? { from: previous.move.from, to: previous.move.to } : null;
    matchEnd = 0;
    clearSelection();
    renderAll();
    highlightMoveSquares();
    startChessClock();
    renderClocks();
}

function newGame() {
    if (state.matchScored) return;
    stopChessClock();
    timeoutLoserSlot = null;
    matchEnd = 0;
    pendingPromotion = null;
    hidePromotionModal();
    clearMovePop();
    resetPositionState();
    state.time1 = state.startTime1;
    state.time2 = state.startTime2;
    state.gameElapsedSeconds = 0;
    state.currentTurnElapsedSeconds = 0;
    state.moveLog = [];
    matchStart = performance.now();
    renderAll();
    startChessClock();
    renderClocks();
}

function toggleFlip() {
    flipped = !flipped;
    buildBoard();
    renderBoard();
}

function handleSquareClick(square) {
    if (applyChessClockElapsed()) return;
    if (pendingPromotion || state.matchScored || isGameOver()) return;
    const piece = game.pieces[square];

    if (selectedSquare) {
        const moves = targetMoves.get(square);
        if (moves && moves.length) {
            if (moves[0].promotion) openPromotion(moves);
            else makeMove(moves[0]);
            return;
        }
        if (square === selectedSquare) {
            clearSelection();
            renderBoard();
            return;
        }
        if (piece && piece.color === game.turn) {
            selectSquare(square);
            return;
        }
        clearSelection();
        renderBoard();
        return;
    }

    if (piece && piece.color === game.turn) {
        selectSquare(square);
    }
}

function reopenResultFromStatus() {
    if (state.matchScored || !isGameOver()) return;
    const modal = document.getElementById('resultModal');
    if (modal && modal.style.display === 'flex') return;
    openChessResult(resultOptionsForGame());
}

function refreshTexts() {
    const boardEl = document.getElementById('chessBoard');
    if (boardEl) boardEl.setAttribute('aria-label', t('koordinatenBoardLabel'));
    updatePlayersLine();
    renderBoard();
    renderClocks();
    renderStatus();
    renderMoves();
}

function startChessMatch() {
    stopChessClock();
    if (state.player1Color !== 'white' && state.player1Color !== 'black') {
        state.player1Color = 'white';
        state.player2Color = 'black';
    } else {
        state.player2Color = state.player1Color === 'white' ? 'black' : 'white';
    }
    // Spieler 1 (unten) bleibt unten; ist Spieler 1 Schwarz, wird das Brett gedreht
    flipped = state.player1Color === 'black';
    timeoutLoserSlot = null;
    matchEnd = 0;
    pendingPromotion = null;
    hidePromotionModal();
    clearMovePop();
    resetPositionState();
    state.time1 = state.startTime1;
    state.time2 = state.startTime2;
    state.gameElapsedSeconds = 0;
    state.currentTurnElapsedSeconds = 0;
    state.moveLog = [];
    matchStart = performance.now();
    state.chessMatchActive = true;
    buildBoard();
    updatePlayersLine();
    renderAll();
    document.getElementById('chessMenu').style.display = 'flex';
    startChessClock();
    renderClocks();
}

function closeChess() {
    stopChessClock();
    if (pendingPromotion) cancelPromotion();
    timeoutLoserSlot = null;
    matchEnd = 0;
    matchStart = 0;
    const statusEl = document.getElementById('chessStatus');
    if (statusEl) {
        statusEl.removeAttribute('role');
        statusEl.removeAttribute('tabindex');
        statusEl.removeAttribute('title');
    }
    document.getElementById('chessMenu').style.display = 'none';
    document.getElementById('playMenu').style.display = 'flex';
    state.chessMatchActive = false;
}

function closeChessBoard() {
    stopChessClock();
    timeoutLoserSlot = null;
    matchEnd = 0;
    matchStart = 0;
    if (pendingPromotion) {
        pendingPromotion = null;
        hidePromotionModal();
    }
    document.getElementById('chessMenu').style.display = 'none';
    state.chessMatchActive = false;
}

export function initChess() {
    hooks.refreshChess = refreshTexts;
    hooks.startChessMatch = startChessMatch;
    hooks.closeChessBoard = closeChessBoard;

    resetPositionState();
    buildBoard();

    document.getElementById('chessBackBtn')?.addEventListener('click', closeChess);
    document.getElementById('chessNewBtn')?.addEventListener('click', newGame);
    document.getElementById('chessUndoBtn')?.addEventListener('click', undoMove);
    document.getElementById('chessFlipBtn')?.addEventListener('click', toggleFlip);
    document.getElementById('chessStatus')?.addEventListener('click', reopenResultFromStatus);
    document.getElementById('chessPromoCancelBtn')?.addEventListener('click', cancelPromotion);
    document.querySelectorAll('#chessPromotionModal .chess-promo-btn').forEach(btn => {
        btn.addEventListener('click', () => choosePromotion(btn.dataset.promotion));
    });

    refreshTexts();
    renderAll();
}
