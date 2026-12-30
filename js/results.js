// Ergebnis-Dialog: Partie bewerten, Elo/S/U/N aktualisieren, Turnierpartie übernehmen

import { state } from './state.js';
import {
    savePlayers,
    saveMatchHistory,
    saveTournament,
    getPlayerById,
    formatSigned,
    formatPlayerName,
    playerNameHtml,
    escapeHtml,
    createId
} from './core.js';
import { calculateNewElo } from './logic/elo.js';
import { analyzeMoveLog, formatMoveDurationParts } from './logic/review.js';
import {
    isKnockout,
    findTournamentMatch,
    propagateKnockoutWinners
} from './logic/tournament.js';
import {
    isRatedMatch,
    togglePause,
    stopGame,
    resetGame,
    updateDisplay
} from './timer.js';
import { hooks } from './hooks.js';
import { t } from '../i18n.js';

function formatMoveDuration(seconds) {
    const { minutes, seconds: secs } = formatMoveDurationParts(seconds);
    if (minutes === 0) return t('moveDurationSeconds', { seconds: secs });
    if (secs === 0) return t('moveDurationMinutes', { minutes });
    return t('moveDurationMinSec', { minutes, seconds: secs });
}

function renderMoveReview() {
    const box = document.getElementById('moveReviewBox');
    if (!box) return;
    // Beim lokalen Schachspiel gibt es keine Uhren-Zeiten pro Zug
    if (state.chessMatchActive) {
        box.style.display = 'none';
        box.innerHTML = '';
        return;
    }
    const p1 = getPlayerById(state.selectedPlayer1Id);
    const p2 = getPlayerById(state.selectedPlayer2Id);
    const nameFor = (slot) => slot === 1
        ? (p1 ? formatPlayerName(p1) : t('gastUnten'))
        : (p2 ? formatPlayerName(p2) : t('gastOben'));

    const review = analyzeMoveLog(state.moveLog);
    const heading = t('zugAnalyse');

    if (!review.fastest || !review.longest) {
        box.innerHTML = `
            <h3 class="stats-subheading">${escapeHtml(heading)}</h3>
            <p class="menu-label stats-empty-note">${escapeHtml(t('zugAnalyseKeineDaten'))}</p>
        `;
        box.style.display = 'block';
        return;
    }

    const fastestNames = review.fastest.slots.map(nameFor).join(' & ');
    const fastestValue = t('zugAnalyseSchnellsterWert', {
        name: fastestNames,
        duration: formatMoveDuration(review.fastest.averageSeconds)
    });
    const longestValue = t('zugAnalyseLaengsterWert', {
        name: nameFor(review.longest.slot),
        move: review.longest.globalMoveNumber,
        duration: formatMoveDuration(review.longest.seconds)
    });

    box.innerHTML = `
        <h3 class="stats-subheading">${escapeHtml(heading)}</h3>
        <div class="stat-row"><span>${escapeHtml(t('zugAnalyseSchnellster'))}</span><strong>${escapeHtml(fastestValue)}</strong></div>
        <div class="stat-row"><span>${escapeHtml(t('zugAnalyseLaengster'))}</span><strong>${escapeHtml(longestValue)}</strong></div>
    `;
    box.style.display = 'block';
}

// Aktueller Hinweis im Ergebnisdialog, damit er bei Sprachwechsel neu übersetzt wird
let activeHintSlot = null;
let activeHintKey = null;

function resolveWinnerName(slot, p1, p2) {
    if (slot === 'p1') return p1 ? formatPlayerName(p1) : t('gastUnten');
    return p2 ? formatPlayerName(p2) : t('gastOben');
}

// Hebt bei einer Aufgabe/erkannten Partie den Sieg- bzw. Remis-Button hervor und setzt den Hinweis
function setPreselectedWinner(slot, p1, p2, hintKey = null) {
    const resultIds = ['winP1Btn', 'winP2Btn', 'drawBtn'];
    resultIds.forEach(id => document.getElementById(id)?.classList.remove('preselected'));

    const modal = document.getElementById('resultModal');
    const hint = document.getElementById('resignHint');
    const targetId = slot === 'p1' ? 'winP1Btn' : slot === 'p2' ? 'winP2Btn' : slot === 'draw' ? 'drawBtn' : null;
    const target = targetId ? document.getElementById(targetId) : null;

    if (!target) {
        if (hint) {
            hint.style.display = 'none';
            hint.textContent = '';
        }
        if (modal) delete modal.dataset.preferredFocus;
        return;
    }

    target.classList.add('preselected');
    if (modal) modal.dataset.preferredFocus = targetId;
    if (!hint) return;

    if (slot === 'draw') {
        if (hintKey) {
            hint.textContent = t(hintKey);
            hint.style.display = 'block';
        } else {
            hint.style.display = 'none';
            hint.textContent = '';
        }
        return;
    }

    const winnerName = resolveWinnerName(slot, p1, p2);
    hint.textContent = hintKey ? t(hintKey, { name: winnerName }) : t('aufgebenHinweis', { name: winnerName });
    hint.style.display = 'block';
}

function refreshResultHint() {
    if (state.matchScored || !activeHintSlot) return;
    const hint = document.getElementById('resignHint');
    if (!hint) return;
    if (activeHintSlot === 'draw') {
        if (activeHintKey) hint.textContent = t(activeHintKey);
        return;
    }
    const p1 = getPlayerById(state.selectedPlayer1Id);
    const p2 = getPlayerById(state.selectedPlayer2Id);
    const winnerName = resolveWinnerName(activeHintSlot, p1, p2);
    hint.textContent = activeHintKey
        ? t(activeHintKey, { name: winnerName })
        : t('aufgebenHinweis', { name: winnerName });
}

export function openResultModal(options = {}) {
    const presetWinner = options && (options.presetWinner === 'p1' || options.presetWinner === 'p2')
        ? options.presetWinner
        : null;
    const presetDraw = Boolean(options && options.presetDraw);
    const preset = presetWinner || (presetDraw ? 'draw' : null);
    const hintKey = options && typeof options.hintKey === 'string' ? options.hintKey : null;

    if (state.activePlayer && !state.isPaused) {
        togglePause();
    }

    const p1 = getPlayerById(state.selectedPlayer1Id);
    const p2 = getPlayerById(state.selectedPlayer2Id);
    const name1 = p1 ? playerNameHtml(p1) : escapeHtml(t('gastUnten'));
    const name2 = p2 ? playerNameHtml(p2) : escapeHtml(t('gastOben'));

    document.getElementById('winP1Btn').innerHTML = t('p1Gewinnt', { name: name1 });
    document.getElementById('winP2Btn').innerHTML = t('p2Gewinnt', { name: name2 });

    document.getElementById('resultButtonsGroup').style.display = state.matchScored ? 'none' : 'flex';
    const drawBtn = document.getElementById('drawBtn');
    if (drawBtn) {
        drawBtn.style.display = (state.activeTournamentMatchId && isKnockout(state.tournament)) ? 'none' : '';
    }
    if (!state.matchScored) {
        document.getElementById('eloSummaryBox').style.display = 'none';
        document.getElementById('closeResultBtn').textContent = t('abbrechen');
    }
    activeHintSlot = state.matchScored ? null : preset;
    activeHintKey = hintKey;
    setPreselectedWinner(activeHintSlot, p1, p2, hintKey);

    renderMoveReview();
    document.getElementById('resultModal').style.display = 'flex';
}

export function processMatchResult(scoreP1) {
    if (state.matchScored) return;
    if (state.activeTournamentMatchId && isKnockout(state.tournament) && scoreP1 === 0.5) return;

    const p1 = getPlayerById(state.selectedPlayer1Id);
    const p2 = getPlayerById(state.selectedPlayer2Id);
    const inTournament = Boolean(state.activeTournamentMatchId);
    const tournamentRated = !inTournament || !state.tournament || state.tournament.eloEnabled !== false;
    const rated = p1 && p2 && (inTournament ? tournamentRated : isRatedMatch());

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

    state.matchHistory.unshift({
        id: createId(),
        date: new Date().toISOString(),
        p1Id: p1 ? p1.id : null,
        p2Id: p2 ? p2.id : null,
        p1Name: name1,
        p2Name: name2,
        scoreP1,
        diff1,
        diff2,
        elo1After: p1 ? p1.elo : null,
        elo2After: p2 ? p2.elo : null,
        rated: Boolean(rated),
        tournament: Boolean(state.activeTournamentMatchId),
        tournamentId: state.activeTournamentMatchId && state.tournament ? state.tournament.id : null,
        p1Color: state.player1Color || null,
        durationSeconds: Math.max(0, Math.round(state.gameElapsedSeconds || 0))
    });
    saveMatchHistory();
    savePlayers();

    if (state.activeTournamentMatchId) {
        const tMatch = findTournamentMatch(state.tournament, state.activeTournamentMatchId);
        if (tMatch && !tMatch.result) {
            tMatch.result = scoreP1 === 1 ? 'a' : scoreP1 === 0 ? 'b' : 'draw';
            tMatch.scoreA = scoreP1;
            tMatch.eloRated = Boolean(rated);
            tMatch.diffA = diff1;
            tMatch.diffB = diff2;
            tMatch.playedAt = new Date().toISOString();
            if (isKnockout(state.tournament)) {
                propagateKnockoutWinners(state.tournament);
            }
            saveTournament();
        }
    }

    state.matchScored = true;
    stopGame();
    updateDisplay();
    hooks.updateSelectedPlayerButtons?.();
    hooks.renderPlayersList?.();
    hooks.renderMatchHistory?.();
    if (state.currentProfilePlayerId) hooks.renderPlayerStats?.();
    if (state.tournament) hooks.renderTournament?.();
    hooks.renderGlobalStatistics?.();

    const summaryBox = document.getElementById('eloSummaryBox');
    if (rated) {
        summaryBox.innerHTML = `<strong>${escapeHtml(t('neueElo'))}</strong><br><br>
            ${playerNameHtml(p1)}: ${oldElo1} → <strong>${p1.elo}</strong> (${formatSigned(diff1)})<br>
            ${playerNameHtml(p2)}: ${oldElo2} → <strong>${p2.elo}</strong> (${formatSigned(diff2)})`;
    } else {
        summaryBox.innerHTML = `<strong>${escapeHtml(t('matchSaved'))}</strong>`;
    }

    renderMoveReview();
    document.getElementById('resultButtonsGroup').style.display = 'none';
    summaryBox.style.display = 'block';
    document.getElementById('closeResultBtn').textContent = t('fertig');
    activeHintSlot = null;
    activeHintKey = null;
    const hint = document.getElementById('resignHint');
    if (hint) {
        hint.style.display = 'none';
        hint.textContent = '';
    }
}

export function initResults() {
    hooks.openResultModal = openResultModal;
    hooks.refreshResultReview = renderMoveReview;
    hooks.refreshResultHint = refreshResultHint;

    document.getElementById('openResultBtn')?.addEventListener('click', () => openResultModal());
    document.getElementById('winP1Btn')?.addEventListener('click', () => processMatchResult(1));
    document.getElementById('winP2Btn')?.addEventListener('click', () => processMatchResult(0));
    document.getElementById('drawBtn')?.addEventListener('click', () => processMatchResult(0.5));

    // Aufgabe über die Flagge auf der eigenen Uhr: Gegner ist als Sieger vorgewählt
    [['resignP1Btn', 'p2'], ['resignP2Btn', 'p1']].forEach(([btnId, presetWinner]) => {
        document.getElementById(btnId)?.addEventListener('click', (e) => {
            e.stopPropagation();
            if (state.matchScored) return;
            if (document.getElementById('resultModal')?.style.display === 'flex') return;
            openResultModal({ presetWinner });
        });
    });

    document.getElementById('closeResultBtn')?.addEventListener('click', () => {
        document.getElementById('resultModal').style.display = 'none';
        if (state.matchScored) {
            const wasTournament = Boolean(state.activeTournamentMatchId);
            state.activeTournamentMatchId = null;
            state.selectedPlayer1Id = null;
            state.selectedPlayer2Id = null;
            hooks.updateSelectedPlayerButtons?.();
            resetGame();
            hooks.closeChessBoard?.();
            document.getElementById('playMenu').style.display = 'none';
            if (wasTournament) {
                state.showTournamentSetup = false;
                hooks.renderTournament?.();
                document.getElementById('tournamentMenu').style.display = 'flex';
            } else {
                document.getElementById('mainMenu').style.display = 'flex';
            }
        }
    });
}
