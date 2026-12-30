// Turnier-UI: Setup, aktives Turnier, Turnierbaum, Archiv, Gewinner-Animation

import { state, TOURNAMENT_MAX_PLAYERS } from './state.js';
import {
    savePlayers,
    saveMatchHistory,
    saveTournament,
    saveTournamentHistory,
    getPlayerById,
    playerNameHtml,
    formatTime,
    formatHistoryDate,
    formatSigned,
    formatPlayerStats,
    escapeHtml,
    makeKeyboardButton,
    getMatchPlayedAt,
    getTournamentCreatedAt,
    prefersReducedMotion,
    createId
} from './core.js';
import {
    isKnockout,
    generateKnockout,
    generateRoundRobin,
    propagateKnockoutWinners,
    computeTournamentStandings,
    getKnockoutChampion,
    getTournamentWinner,
    findTournamentMatch,
    getArchivedMatch
} from './logic/tournament.js';
import { calculateNewElo } from './logic/elo.js';
import { resetGame } from './timer.js';
import { hooks } from './hooks.js';
import { t } from '../i18n.js';

function getKnockoutRoundName(roundIndex, totalRounds) {
    const remaining = totalRounds - roundIndex - 1;
    if (remaining === 0) return t('finale');
    if (remaining === 1) return t('halbfinale');
    if (remaining === 2) return t('viertelfinale');
    if (remaining === 3) return t('achtelfinale');
    return t('rundenLabel', { n: roundIndex + 1 });
}

function getArchivedTournament(id) {
    return state.tournamentHistory.find(x => x.id === id) || null;
}

export function renderTournamentSetup() {
    const list = document.getElementById('tournamentPlayerList');
    const countEl = document.getElementById('tournamentCount');
    const createBtn = document.getElementById('createTournamentBtn');
    if (!list || !countEl || !createBtn) return;

    list.innerHTML = '';
    state.tournamentSelectedIds = state.tournamentSelectedIds.filter(id =>
        state.players.some(p => p.id === id)
    );

    if (state.players.length < 3) {
        list.innerHTML = `<p class="menu-label">${escapeHtml(t('turnierZuWenigSpieler'))}</p>`;
        countEl.textContent = '';
        createBtn.disabled = true;
        createBtn.style.opacity = '0.5';
        return;
    }

    const sorted = [...state.players].sort((a, b) => b.elo - a.elo);
    sorted.forEach(p => {
        const card = document.createElement('div');
        card.className = 'player-card tournament-player';
        makeKeyboardButton(card);
        if (state.tournamentSelectedIds.includes(p.id)) card.classList.add('selected');
        card.setAttribute('aria-pressed', String(state.tournamentSelectedIds.includes(p.id)));
        const lockIcon = p.password ? '🔒 ' : '';
        card.innerHTML = `
            <div>
                <strong>${lockIcon}${playerNameHtml(p)}</strong>
                <span class="player-stats">${escapeHtml(formatPlayerStats(p))}</span>
            </div>
            <div>
                <span class="player-elo-badge">${p.elo} Elo</span>
            </div>
        `;
        const toggle = () => {
            if (state.tournamentSelectedIds.includes(p.id)) {
                state.tournamentSelectedIds = state.tournamentSelectedIds.filter(id => id !== p.id);
                renderTournamentSetup();
            } else if (state.tournamentSelectedIds.length < TOURNAMENT_MAX_PLAYERS) {
                if (p.password) {
                    state.pendingPlayerChoice = p;
                    state.pendingPasswordContext = 'tournament';
                    document.getElementById('passwordModalTitle').textContent = t('passwortFuer', { name: p.name });
                    document.getElementById('verifyPasswordInput').value = '';
                    document.getElementById('passwordErrorMsg').style.display = 'none';
                    document.getElementById('passwordModal').style.display = 'flex';
                } else {
                    state.tournamentSelectedIds.push(p.id);
                    renderTournamentSetup();
                }
            }
        };
        card.addEventListener('click', toggle);
        card.addEventListener('keydown', (e) => {
            if (e.target !== card) return;
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggle();
            }
        });
        list.appendChild(card);
    });

    countEl.textContent = t('turnierAuswahlCount', { count: state.tournamentSelectedIds.length });
    const valid = state.tournamentSelectedIds.length >= 3 &&
        state.tournamentSelectedIds.length <= TOURNAMENT_MAX_PLAYERS;
    createBtn.disabled = !valid;
    createBtn.style.opacity = valid ? '1' : '0.5';
}

function renderTournamentSchedule() {
    const container = document.getElementById('tournamentSchedule');
    if (!container) return;
    container.innerHTML = '';
    if (!state.tournament) return;

    const knockout = isKnockout(state.tournament);
    const totalRounds = state.tournament.rounds.length;

    state.tournament.rounds.forEach((round, roundIdx) => {
        const heading = document.createElement('h3');
        heading.className = 'tournament-round-title';
        heading.textContent = knockout
            ? getKnockoutRoundName(roundIdx, totalRounds)
            : t('rundenLabel', { n: roundIdx + 1 });
        container.appendChild(heading);

        round.forEach(match => {
            const row = document.createElement('div');
            row.className = 'tournament-match';

            const title = document.createElement('div');
            title.className = 'tournament-match-title';
            if (match.isBye) {
                const present = match.aName || match.bName || '';
                title.textContent = `${present} – ${t('freilos')}`;
            } else {
                title.textContent = `${match.aName || t('offen')} vs. ${match.bName || t('offen')}`;
            }
            row.appendChild(title);

            if (match.result) {
                const done = document.createElement('div');
                done.className = 'tournament-match-done';
                if (match.isBye) {
                    done.textContent = t('freilos');
                } else {
                    const scoreText = match.result === 'a' ? '1:0' : match.result === 'b' ? '0:1' : '½:½';
                    const diffA = formatSigned(match.diffA || 0);
                    const diffB = formatSigned(match.diffB || 0);
                    done.textContent = match.eloRated === false
                        ? scoreText
                        : `${scoreText} (${diffA} / ${diffB} Elo)`;
                }
                row.appendChild(done);
            } else if (match.aId && match.bId) {
                const actions = document.createElement('div');
                actions.className = 'tournament-match-actions';

                const btnA = document.createElement('button');
                btnA.type = 'button';
                btnA.className = 'tournament-result-btn';
                btnA.textContent = t('turnierSieg', { name: match.aName });
                btnA.addEventListener('click', () => applyTournamentMatchResult(match.id, 'a'));

                const btnB = document.createElement('button');
                btnB.type = 'button';
                btnB.className = 'tournament-result-btn';
                btnB.textContent = t('turnierSieg', { name: match.bName });
                btnB.addEventListener('click', () => applyTournamentMatchResult(match.id, 'b'));

                const btnPlay = document.createElement('button');
                btnPlay.type = 'button';
                btnPlay.className = 'tournament-play-btn';
                btnPlay.textContent = t('mitUhrSpielen');
                btnPlay.addEventListener('click', () => playTournamentMatch(match.id));

                if (knockout) {
                    actions.append(btnA, btnB, btnPlay);
                } else {
                    const btnDraw = document.createElement('button');
                    btnDraw.type = 'button';
                    btnDraw.className = 'tournament-result-btn';
                    btnDraw.textContent = t('turnierRemis');
                    btnDraw.addEventListener('click', () => applyTournamentMatchResult(match.id, 'draw'));
                    actions.append(btnA, btnDraw, btnB, btnPlay);
                }
                row.appendChild(actions);
            }

            container.appendChild(row);
        });
    });
}

function drawBracketConnectors(container) {
    if (!container || container.style.display === 'none') return;
    const svg = container.querySelector('.bracket-lines');
    if (!svg) return;
    const cRect = container.getBoundingClientRect();
    if (cRect.width === 0 || cRect.height === 0) return;

    const width = container.scrollWidth;
    const height = container.scrollHeight;
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    svg.style.width = `${width}px`;
    svg.style.height = `${height}px`;
    svg.innerHTML = '';

    const rounds = Array.from(container.querySelectorAll('.bracket-round'));
    const toLocal = (el) => {
        const r = el.getBoundingClientRect();
        return {
            left: r.left - cRect.left + container.scrollLeft,
            right: r.right - cRect.left + container.scrollLeft,
            cy: (r.top + r.bottom) / 2 - cRect.top + container.scrollTop,
            width: r.width
        };
    };

    for (let r = 0; r < rounds.length - 1; r++) {
        const sources = Array.from(rounds[r].querySelectorAll('.bracket-match')).map(toLocal);
        const targets = Array.from(rounds[r + 1].querySelectorAll('.bracket-match')).map(toLocal);

        targets.forEach((target, j) => {
            const a = sources[j * 2];
            const b = sources[j * 2 + 1];
            if (!a || !b || a.width === 0 || b.width === 0 || target.width === 0) return;

            const midX = (Math.max(a.right, b.right) + target.left) / 2;
            const yMin = Math.min(a.cy, b.cy, target.cy);
            const yMax = Math.max(a.cy, b.cy, target.cy);

            const d = [
                `M ${a.right.toFixed(1)} ${a.cy.toFixed(1)} H ${midX.toFixed(1)}`,
                `M ${b.right.toFixed(1)} ${b.cy.toFixed(1)} H ${midX.toFixed(1)}`,
                `M ${midX.toFixed(1)} ${yMin.toFixed(1)} V ${yMax.toFixed(1)}`,
                `M ${midX.toFixed(1)} ${target.cy.toFixed(1)} H ${target.left.toFixed(1)}`
            ].join(' ');

            const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            path.setAttribute('d', d);
            path.setAttribute('class', 'bracket-connector');
            svg.appendChild(path);
        });
    }
}

function redrawVisibleBracketConnectors() {
    ['tournamentBracket', 'archiveTournamentBracket'].forEach(id => {
        const el = document.getElementById(id);
        if (el && el.style.display !== 'none') drawBracketConnectors(el);
    });
}

function buildTournamentBracket(container, tour, onMatchClick) {
    container.innerHTML = '';
    if (!isKnockout(tour)) {
        container.style.display = 'none';
        return;
    }
    container.style.display = 'flex';

    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'bracket-lines');
    svg.setAttribute('aria-hidden', 'true');
    container.appendChild(svg);

    const totalRounds = tour.rounds.length;
    tour.rounds.forEach((round, roundIdx) => {
        const col = document.createElement('div');
        col.className = 'bracket-round';

        const title = document.createElement('div');
        title.className = 'bracket-round-title';
        title.textContent = getKnockoutRoundName(roundIdx, totalRounds);
        col.appendChild(title);

        const matchesWrap = document.createElement('div');
        matchesWrap.className = 'bracket-matches';

        round.forEach(match => {
            const card = document.createElement('div');
            card.className = 'bracket-match';
            if (match.isBye) card.classList.add('bye');

            const sides = [
                { name: match.aName, id: match.aId, side: 'a' },
                { name: match.bName, id: match.bId, side: 'b' }
            ];
            sides.forEach(side => {
                const row = document.createElement('div');
                row.className = 'bracket-player';
                const nameSpan = document.createElement('span');
                nameSpan.className = 'bracket-player-name';
                if (match.isBye) {
                    nameSpan.textContent = side.id ? side.name : '';
                    if (!side.id) row.style.visibility = 'hidden';
                } else {
                    nameSpan.textContent = side.id ? side.name : t('offen');
                    if (!side.id) row.classList.add('tbd');
                }
                row.appendChild(nameSpan);

                if (match.result && !match.isBye) {
                    const scoreSpan = document.createElement('span');
                    scoreSpan.className = 'bracket-score';
                    if (match.result === 'draw') {
                        scoreSpan.textContent = '½';
                    } else {
                        scoreSpan.textContent = match.result === side.side ? '1' : '0';
                    }
                    row.appendChild(scoreSpan);
                    if (match.result === side.side) row.classList.add('winner');
                }
                card.appendChild(row);
            });

            if (match.isBye) {
                const byeNote = document.createElement('div');
                byeNote.className = 'bracket-bye-note';
                byeNote.textContent = t('freilos');
                card.appendChild(byeNote);
            } else if (onMatchClick && match.aId && match.bId) {
                card.classList.add('clickable');
                makeKeyboardButton(card);
                card.addEventListener('click', () => onMatchClick(match));
                card.addEventListener('keydown', (e) => {
                    if (e.target !== card) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onMatchClick(match);
                    }
                });
            }

            if (!match.isBye && match.result) {
                const matchDateText = formatHistoryDate(getMatchPlayedAt(tour, match));
                if (matchDateText) {
                    const dateNote = document.createElement('div');
                    dateNote.className = 'bracket-date';
                    dateNote.textContent = `🕒 ${matchDateText}`;
                    card.appendChild(dateNote);
                }
            }

            const slot = document.createElement('div');
            slot.className = 'bracket-slot';
            slot.appendChild(card);
            matchesWrap.appendChild(slot);
        });

        col.appendChild(matchesWrap);
        container.appendChild(col);
    });

    requestAnimationFrame(() => drawBracketConnectors(container));
}

function renderTournamentBracket() {
    const container = document.getElementById('tournamentBracket');
    if (!container) return;
    buildTournamentBracket(container, state.tournament, null);
}

function renderTournamentInfo() {
    const el = document.getElementById('tournamentInfo');
    if (!el || !state.tournament) return;
    const formatText = isKnockout(state.tournament) ? t('formatKnockout') : t('formatRoundRobin');
    const timeText = state.tournament.timeMode === 'custom'
        ? t('zeitProSpiel')
        : t('turnierZeitAnzeige', { time: formatTime(state.tournament.timeSeconds || 600) });
    const eloText = t(state.tournament.eloEnabled !== false ? 'eloAn' : 'eloAus');
    const parts = [];
    if (state.tournament.name) parts.push(`🏆 ${state.tournament.name}`);
    parts.push(formatText, timeText, eloText);
    if (state.tournament.incrementEnabled && state.tournament.incrementSeconds) {
        parts.push(t('turnierInkrementAnzeige', { sec: state.tournament.incrementSeconds }));
    }
    const createdText = formatHistoryDate(getTournamentCreatedAt(state.tournament));
    if (createdText) parts.push(`🕒 ${createdText}`);
    el.textContent = parts.join(' · ');
}

function renderArchiveSchedule(tour, container) {
    container.innerHTML = '';
    tour.rounds.forEach((round, roundIdx) => {
        const heading = document.createElement('h3');
        heading.className = 'tournament-round-title';
        heading.textContent = t('rundenLabel', { n: roundIdx + 1 });
        container.appendChild(heading);

        round.forEach(match => {
            const row = document.createElement('div');
            row.className = 'tournament-match archive-match-row';
            const clickable = Boolean(match.aId && match.bId);
            if (clickable) {
                row.classList.add('clickable');
                makeKeyboardButton(row);
            }

            const title = document.createElement('div');
            title.className = 'tournament-match-title';
            title.textContent = `${match.aName || t('offen')} vs. ${match.bName || t('offen')}`;
            row.appendChild(title);

            if (match.result) {
                const done = document.createElement('div');
                done.className = 'tournament-match-done';
                const scoreText = match.result === 'a' ? '1:0' : match.result === 'b' ? '0:1' : '½:½';
                const diffA = formatSigned(match.diffA || 0);
                const diffB = formatSigned(match.diffB || 0);
                done.textContent = match.eloRated === false
                    ? scoreText
                    : `${scoreText} (${diffA} / ${diffB} Elo)`;
                row.appendChild(done);

                const playedText = formatHistoryDate(getMatchPlayedAt(tour, match));
                if (playedText) {
                    const dateEl = document.createElement('div');
                    dateEl.className = 'history-date';
                    dateEl.textContent = `🕒 ${playedText}`;
                    row.appendChild(dateEl);
                }
            }

            if (clickable) {
                const open = () => openArchiveMatchDetail(match.id);
                row.addEventListener('click', open);
                row.addEventListener('keydown', (e) => {
                    if (e.target !== row) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        open();
                    }
                });
            }
            container.appendChild(row);
        });
    });
}

function renderArchiveTournament(tour) {
    if (!tour) return;
    const titleEl = document.getElementById('archiveTournamentTitle');
    if (titleEl) titleEl.textContent = tour.name ? `🏆 ${tour.name}` : t('turnierBaum');
    const infoEl = document.getElementById('archiveTournamentInfo');
    const bracketEl = document.getElementById('archiveTournamentBracket');
    const scheduleEl = document.getElementById('archiveTournamentSchedule');

    if (infoEl) {
        const formatText = isKnockout(tour) ? t('formatKnockout') : t('formatRoundRobin');
        const timeText = tour.timeMode === 'custom'
            ? t('zeitProSpiel')
            : t('turnierZeitAnzeige', { time: formatTime(tour.timeSeconds || 600) });
        const eloText = t(tour.eloEnabled !== false ? 'eloAn' : 'eloAus');
        const winner = getTournamentWinner(tour);
        const parts = [
            formatText,
            timeText,
            eloText,
            winner ? t('historyTournamentWinner', { name: winner.name }) : t('tournamentRunning')
        ];
        const dateText = formatHistoryDate(getTournamentCreatedAt(tour));
        if (dateText) parts.push(`🕒 ${dateText}`);
        infoEl.textContent = parts.join(' · ');
    }

    if (isKnockout(tour)) {
        if (bracketEl) buildTournamentBracket(bracketEl, tour, (match) => openArchiveMatchDetail(match.id));
        if (scheduleEl) {
            scheduleEl.innerHTML = '';
            scheduleEl.style.display = 'none';
        }
    } else {
        if (bracketEl) {
            bracketEl.style.display = 'none';
            bracketEl.innerHTML = '';
        }
        if (scheduleEl) {
            scheduleEl.style.display = '';
            renderArchiveSchedule(tour, scheduleEl);
        }
    }
}

function openTournamentArchive(tournamentId) {
    const archived = getArchivedTournament(tournamentId);
    if (!archived) return;
    state.currentArchiveTournamentId = tournamentId;
    state.currentArchiveMatchId = null;
    document.getElementById('historyMenu').style.display = 'none';
    renderArchiveTournament(archived);
    document.getElementById('tournamentArchiveModal').style.display = 'flex';
}

function appendDetailRow(box, label, value) {
    const row = document.createElement('div');
    row.className = 'stat-row';
    const labelSpan = document.createElement('span');
    labelSpan.textContent = label;
    const valueStrong = document.createElement('strong');
    valueStrong.textContent = value;
    row.append(labelSpan, valueStrong);
    box.appendChild(row);
}

function renderMatchDetail(tour, match) {
    const title = document.getElementById('matchDetailTitle');
    if (title) title.textContent = `${match.aName || t('offen')} vs. ${match.bName || t('offen')}`;

    const roundEl = document.getElementById('matchDetailRound');
    if (roundEl) {
        roundEl.textContent = isKnockout(tour)
            ? getKnockoutRoundName((match.round || 1) - 1, tour.rounds.length)
            : t('rundenLabel', { n: match.round || 1 });
    }

    const box = document.getElementById('matchDetailBox');
    if (box) {
        box.innerHTML = '';
        let resultText = '–';
        if (match.result === 'draw') resultText = '½:½';
        else if (match.result === 'a') resultText = '1:0';
        else if (match.result === 'b') resultText = '0:1';
        appendDetailRow(box, t('ergebnis'), resultText);

        if (match.result === 'a') {
            appendDetailRow(box, t('matchDetailWinner'), match.aName || '');
        } else if (match.result === 'b') {
            appendDetailRow(box, t('matchDetailWinner'), match.bName || '');
        }

        const playedAt = getMatchPlayedAt(tour, match);
        if (playedAt) {
            const dateText = formatHistoryDate(playedAt);
            if (dateText) appendDetailRow(box, t('datumLabel'), dateText);
        }

        if (match.result && !match.isBye) {
            if (match.eloRated === false) {
                appendDetailRow(box, t('eloAenderung'), t('matchDetailNoElo'));
            } else {
                appendDetailRow(box, `${match.aName} Elo`, formatSigned(match.diffA || 0));
                appendDetailRow(box, `${match.bName} Elo`, formatSigned(match.diffB || 0));
            }
        }
    }

    const playersWrap = document.getElementById('matchDetailPlayers');
    if (playersWrap) {
        playersWrap.innerHTML = '';
        const entries = [
            { id: match.aId, name: match.aName },
            { id: match.bId, name: match.bName }
        ];
        entries.forEach(({ id, name }) => {
            if (!id && !name) return;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'player-card-btn match-detail-player-btn';
            const nameSpan = document.createElement('span');
            const linkedPlayer = id ? getPlayerById(id) : null;
            nameSpan.innerHTML = linkedPlayer ? playerNameHtml(linkedPlayer) : escapeHtml(name || t('offen'));
            const arrow = document.createElement('span');
            arrow.className = 'match-detail-arrow';
            arrow.textContent = '›';
            btn.append(nameSpan, arrow);
            const player = id ? getPlayerById(id) : null;
            if (player) {
                btn.addEventListener('click', () => hooks.openPlayerStats?.(player.id, 'tournamentMatch'));
            } else {
                btn.disabled = true;
                btn.style.opacity = '0.5';
            }
            playersWrap.appendChild(btn);
        });
    }
}

function openArchiveMatchDetail(matchId) {
    const archived = getArchivedTournament(state.currentArchiveTournamentId);
    if (!archived) return;
    const match = getArchivedMatch(archived, matchId);
    if (!match) return;
    state.currentArchiveMatchId = matchId;
    renderMatchDetail(archived, match);
    document.getElementById('tournamentArchiveModal').style.display = 'none';
    document.getElementById('tournamentMatchDetailModal').style.display = 'flex';
}

function refreshTournamentHistoryViews() {
    const archiveModal = document.getElementById('tournamentArchiveModal');
    const detailModal = document.getElementById('tournamentMatchDetailModal');
    if (archiveModal && archiveModal.style.display !== 'none' && state.currentArchiveTournamentId) {
        const archived = getArchivedTournament(state.currentArchiveTournamentId);
        if (archived) renderArchiveTournament(archived);
    } else if (detailModal && detailModal.style.display !== 'none' &&
        state.currentArchiveTournamentId && state.currentArchiveMatchId) {
        const archived = getArchivedTournament(state.currentArchiveTournamentId);
        const match = archived ? getArchivedMatch(archived, state.currentArchiveMatchId) : null;
        if (archived && match) renderMatchDetail(archived, match);
    }
}

function showTournamentWinnerAnimation(name) {
    const overlay = document.getElementById('tournamentWinnerOverlay');
    const confetti = document.getElementById('winnerConfetti');
    if (!overlay) return;
    document.getElementById('tournamentWinnerName').textContent = t('turnierGewinnerTitel', { name });
    if (confetti) {
        confetti.innerHTML = '';
        if (!prefersReducedMotion()) {
            const colors = ['#f1c40f', '#e74c3c', '#3498db', '#2ecc71', '#9b59b6', '#e67e22', '#ffffff'];
            for (let i = 0; i < 70; i++) {
                const piece = document.createElement('span');
                piece.className = 'confetti-piece';
                piece.style.left = `${Math.random() * 100}%`;
                piece.style.backgroundColor = colors[i % colors.length];
                piece.style.width = `${6 + Math.random() * 7}px`;
                piece.style.height = `${10 + Math.random() * 10}px`;
                piece.style.animationDuration = `${2.2 + Math.random() * 2.2}s`;
                piece.style.animationDelay = `${Math.random() * 1.2}s`;
                piece.style.setProperty('--confetti-drift', `${(Math.random() - 0.5) * 160}px`);
                piece.style.setProperty('--confetti-spin', `${(Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 540)}deg`);
                confetti.appendChild(piece);
            }
        }
    }
    overlay.style.display = 'flex';
}

function maybeCelebrateTournamentWinner() {
    if (!state.tournament || state.tournament.winnerCelebrated) return;
    const resultModalEl = document.getElementById('resultModal');
    if (resultModalEl && resultModalEl.style.display !== 'none') return;
    const winner = getTournamentWinner(state.tournament);
    if (!winner) return;
    state.tournament.winnerCelebrated = true;
    saveTournament();
    showTournamentWinnerAnimation(winner.name);
}

function renderTournamentStandings() {
    const container = document.getElementById('tournamentStandings');
    if (!container) return;
    container.innerHTML = '';
    if (!state.tournament) return;

    const { stats, allDone } = computeTournamentStandings(state.tournament);

    const heading = document.createElement('div');
    heading.className = 'standings-heading';
    if (allDone && isKnockout(state.tournament)) {
        const champion = getKnockoutChampion(state.tournament);
        heading.textContent = champion
            ? t('turnierSieger', { name: champion.name })
            : t('abschlusstabelle');
    } else {
        heading.textContent = t(allDone ? 'abschlusstabelle' : 'tabelle');
    }
    container.appendChild(heading);

    const table = document.createElement('table');
    table.className = 'standings-table';
    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    ['#', t('turnierSpielerCol'), t('siegKurz'), t('remisKurz'), t('niederlageKurz'), t('turnierPunkte'), 'Elo']
        .forEach(h => {
            const th = document.createElement('th');
            th.textContent = h;
            headRow.appendChild(th);
        });
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    stats.forEach((s, idx) => {
        const tr = document.createElement('tr');
        const pointsText = Number.isInteger(s.points) ? String(s.points) : s.points.toFixed(1);
        const cells = [
            String(idx + 1),
            s.name,
            String(s.wins),
            String(s.draws),
            String(s.losses),
            pointsText,
            formatSigned(s.eloDiff)
        ];
        cells.forEach(text => {
            const td = document.createElement('td');
            td.textContent = text;
            tr.appendChild(td);
        });
        tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    container.appendChild(table);
}

function syncTournamentSetupControls() {
    document.querySelectorAll('#tournamentFormatGroup .tournament-choice-btn').forEach(btn => {
        const selected = btn.dataset.format === state.tournamentFormat;
        btn.classList.toggle('selected', selected);
        btn.setAttribute('aria-pressed', String(selected));
    });
    document.querySelectorAll('#tournamentTimeModeGroup .tournament-choice-btn').forEach(btn => {
        const selected = btn.dataset.timemode === state.tournamentTimeMode;
        btn.classList.toggle('selected', selected);
        btn.setAttribute('aria-pressed', String(selected));
    });
    const incToggle = document.getElementById('tournamentIncrementToggle');
    const incInput = document.getElementById('tournamentIncrementSeconds');
    if (incToggle && incInput) {
        incToggle.checked = state.tournamentIncrementEnabled;
        incInput.value = state.tournamentIncrementSeconds;
        incInput.disabled = !state.tournamentIncrementEnabled;
    }
    const sameRow = document.getElementById('tournamentSameTimeRow');
    const hint = document.getElementById('tournamentCustomTimeHint');
    if (sameRow) sameRow.style.display = state.tournamentTimeMode === 'same' ? 'flex' : 'none';
    if (hint) hint.style.display = state.tournamentTimeMode === 'custom' ? 'block' : 'none';
}

export function renderTournament() {
    const tournamentMenu = document.getElementById('tournamentMenu');
    if (!tournamentMenu) return;
    const setupDiv = document.getElementById('tournamentSetup');
    const activeDiv = document.getElementById('tournamentActive');
    if (!setupDiv || !activeDiv) return;

    const activeTournamentRunning = Boolean(state.tournament && !state.showTournamentSetup);
    const eloToggle = document.getElementById('tournamentEloToggle');
    if (eloToggle) {
        eloToggle.checked = activeTournamentRunning
            ? state.tournament.eloEnabled !== false
            : state.tournamentEloEnabled;
    }
    const eloRow = document.getElementById('tournamentEloRow');
    if (eloRow) {
        eloRow.style.display = activeTournamentRunning ? 'none' : 'flex';
    }

    if (activeTournamentRunning) {
        setupDiv.style.display = 'none';
        activeDiv.style.display = 'block';
        renderTournamentInfo();
        renderTournamentBracket();
        renderTournamentSchedule();
        renderTournamentStandings();
        maybeCelebrateTournamentWinner();
    } else {
        setupDiv.style.display = 'block';
        activeDiv.style.display = 'none';
        syncTournamentSetupControls();
        renderTournamentSetup();
    }
}

function applyTournamentMatchResult(matchId, outcome) {
    const match = findTournamentMatch(state.tournament, matchId);
    if (!match || match.result) return;
    if (isKnockout(state.tournament) && outcome === 'draw') return;

    const pA = getPlayerById(match.aId);
    const pB = getPlayerById(match.bId);
    const scoreA = outcome === 'a' ? 1 : outcome === 'b' ? 0 : 0.5;

    const useElo = state.tournament.eloEnabled !== false && pA && pB;
    let diffA = 0;
    let diffB = 0;
    if (pA && pB) {
        if (useElo) {
            const oldA = pA.elo;
            const oldB = pB.elo;
            pA.elo = calculateNewElo(oldA, oldB, scoreA);
            pB.elo = calculateNewElo(oldB, oldA, 1 - scoreA);
            diffA = pA.elo - oldA;
            diffB = pB.elo - oldB;
        }

        if (scoreA === 1) {
            pA.wins = (pA.wins || 0) + 1;
            pB.losses = (pB.losses || 0) + 1;
        } else if (scoreA === 0) {
            pB.wins = (pB.wins || 0) + 1;
            pA.losses = (pA.losses || 0) + 1;
        } else {
            pA.draws = (pA.draws || 0) + 1;
            pB.draws = (pB.draws || 0) + 1;
        }
    }

    state.matchHistory.unshift({
        id: createId(),
        date: new Date().toISOString(),
        p1Id: pA ? pA.id : null,
        p2Id: pB ? pB.id : null,
        p1Name: match.aName,
        p2Name: match.bName,
        scoreP1: scoreA,
        diff1: diffA,
        diff2: diffB,
        elo1After: pA ? pA.elo : null,
        elo2After: pB ? pB.elo : null,
        rated: Boolean(useElo),
        tournament: true,
        tournamentId: state.tournament ? state.tournament.id : null,
        p1Color: null,
        durationSeconds: 0
    });
    saveMatchHistory();
    savePlayers();

    match.result = outcome;
    match.scoreA = scoreA;
    match.eloRated = Boolean(useElo);
    match.diffA = diffA;
    match.diffB = diffB;
    match.playedAt = new Date().toISOString();
    if (isKnockout(state.tournament)) {
        propagateKnockoutWinners(state.tournament);
    }
    saveTournament();

    hooks.renderPlayersList?.();
    hooks.renderMatchHistory?.();
    if (state.currentProfilePlayerId) hooks.renderPlayerStats?.();
    hooks.updateSelectedPlayerButtons?.();
    hooks.renderGlobalStatistics?.();
    renderTournament();
}

function startTournamentClockMatch(matchId, secondsA, secondsB = secondsA) {
    const match = findTournamentMatch(state.tournament, matchId);
    if (!match || match.result) return;
    const pA = getPlayerById(match.aId);
    const pB = getPlayerById(match.bId);
    if (!pA || !pB) return;

    state.startTime1 = secondsA;
    state.startTime2 = secondsB;
    state.activeTournamentMatchId = matchId;
    state.selectedPlayer1Id = match.aId;
    state.selectedPlayer2Id = match.bId;
    hooks.updateSelectedPlayerButtons?.();
    document.getElementById('tournamentMenu').style.display = 'none';
    document.getElementById('playMenu').style.display = 'none';
    const playModesMenu = document.getElementById('playModesMenu');
    if (playModesMenu) playModesMenu.style.display = 'none';
    resetGame();
    state.currentIncrementSeconds = state.tournament && state.tournament.incrementEnabled
        ? (state.tournament.incrementSeconds || 0)
        : 0;
}

function playTournamentMatch(matchId) {
    const match = findTournamentMatch(state.tournament, matchId);
    if (!match || match.result) return;
    const pA = getPlayerById(match.aId);
    const pB = getPlayerById(match.bId);
    if (!pA || !pB) return;

    if (state.tournament && state.tournament.timeMode === 'custom') {
        state.pendingTournamentMatchId = matchId;
        const secondsA = state.lastTournamentCustomTimeA || 600;
        const secondsB = state.lastTournamentCustomTimeB || 600;
        document.getElementById('tournamentTimeMatchLabel').textContent = `${match.aName} vs. ${match.bName}`;
        document.getElementById('tournamentTimePlayerAName').textContent = `${t('spieler1')}: ${match.aName}`;
        document.getElementById('tournamentTimePlayerBName').textContent = `${t('spieler2')}: ${match.bName}`;
        document.getElementById('tournamentGameAMin').value = Math.floor(secondsA / 60);
        document.getElementById('tournamentGameASec').value = secondsA % 60;
        document.getElementById('tournamentGameBMin').value = Math.floor(secondsB / 60);
        document.getElementById('tournamentGameBSec').value = secondsB % 60;
        document.getElementById('tournamentTimeModal').style.display = 'flex';
        return;
    }

    const seconds = (state.tournament && state.tournament.timeSeconds) || 600;
    startTournamentClockMatch(matchId, seconds);
}

function returnFromStatsToMatchDetail() {
    const archived = getArchivedTournament(state.currentArchiveTournamentId);
    const match = archived && state.currentArchiveMatchId
        ? getArchivedMatch(archived, state.currentArchiveMatchId)
        : null;
    if (archived && match) {
        renderMatchDetail(archived, match);
        document.getElementById('tournamentMatchDetailModal').style.display = 'flex';
    } else if (archived) {
        renderArchiveTournament(archived);
        document.getElementById('tournamentArchiveModal').style.display = 'flex';
    } else {
        document.getElementById('historyMenu').style.display = 'flex';
    }
}

export function initTournament() {
    hooks.renderTournament = renderTournament;
    hooks.renderTournamentSetup = renderTournamentSetup;
    hooks.refreshTournamentHistoryViews = refreshTournamentHistoryViews;
    hooks.openTournamentArchive = openTournamentArchive;
    hooks.returnFromStatsToMatchDetail = returnFromStatsToMatchDetail;

    window.addEventListener('resize', redrawVisibleBracketConnectors);

    document.getElementById('backFromArchiveBtn')?.addEventListener('click', () => {
        document.getElementById('tournamentArchiveModal').style.display = 'none';
        state.currentArchiveTournamentId = null;
        state.currentArchiveMatchId = null;
        hooks.renderMatchHistory?.();
        document.getElementById('historyMenu').style.display = 'flex';
    });

    document.getElementById('backFromMatchDetailBtn')?.addEventListener('click', () => {
        document.getElementById('tournamentMatchDetailModal').style.display = 'none';
        const archived = getArchivedTournament(state.currentArchiveTournamentId);
        if (archived) {
            renderArchiveTournament(archived);
            document.getElementById('tournamentArchiveModal').style.display = 'flex';
        } else {
            state.currentArchiveMatchId = null;
            document.getElementById('historyMenu').style.display = 'flex';
        }
    });

    document.getElementById('tournamentBtn')?.addEventListener('click', () => {
        state.tournamentSelectedIds = [];
        state.showTournamentSetup = !state.tournament;
        renderTournament();
        document.getElementById('playModesMenu').style.display = 'none';
        document.getElementById('tournamentMenu').style.display = 'flex';
    });

    document.getElementById('backFromTournamentBtn')?.addEventListener('click', () => {
        document.getElementById('tournamentMenu').style.display = 'none';
        document.getElementById('playModesMenu').style.display = 'flex';
    });

    document.getElementById('tournamentEloToggle')?.addEventListener('change', (e) => {
        if (state.tournament && !state.showTournamentSetup) {
            e.target.checked = state.tournament.eloEnabled !== false;
            return;
        }
        state.tournamentEloEnabled = e.target.checked;
    });

    document.getElementById('closeWinnerBtn')?.addEventListener('click', () => {
        const overlay = document.getElementById('tournamentWinnerOverlay');
        if (overlay) overlay.style.display = 'none';
        const confetti = document.getElementById('winnerConfetti');
        if (confetti) confetti.innerHTML = '';
    });

    document.querySelectorAll('#tournamentFormatGroup .tournament-choice-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            state.tournamentFormat = btn.dataset.format;
            syncTournamentSetupControls();
        });
    });

    document.querySelectorAll('#tournamentTimeModeGroup .tournament-choice-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            state.tournamentTimeMode = btn.dataset.timemode;
            syncTournamentSetupControls();
        });
    });

    document.getElementById('confirmTournamentTimeBtn')?.addEventListener('click', () => {
        if (!state.pendingTournamentMatchId) return;
        const minsA = Math.max(0, parseInt(document.getElementById('tournamentGameAMin').value, 10) || 0);
        const secsA = Math.max(0, parseInt(document.getElementById('tournamentGameASec').value, 10) || 0);
        const minsB = Math.max(0, parseInt(document.getElementById('tournamentGameBMin').value, 10) || 0);
        const secsB = Math.max(0, parseInt(document.getElementById('tournamentGameBSec').value, 10) || 0);
        const totalA = Math.max(1, minsA * 60 + secsA);
        const totalB = Math.max(1, minsB * 60 + secsB);
        state.lastTournamentCustomTimeA = totalA;
        state.lastTournamentCustomTimeB = totalB;
        localStorage.setItem('chessClockTournamentCustomTimeA', String(totalA));
        localStorage.setItem('chessClockTournamentCustomTimeB', String(totalB));
        const matchId = state.pendingTournamentMatchId;
        state.pendingTournamentMatchId = null;
        document.getElementById('tournamentTimeModal').style.display = 'none';
        startTournamentClockMatch(matchId, totalA, totalB);
    });

    document.getElementById('cancelTournamentTimeBtn')?.addEventListener('click', () => {
        state.pendingTournamentMatchId = null;
        document.getElementById('tournamentTimeModal').style.display = 'none';
    });

    document.getElementById('newTournamentBtn')?.addEventListener('click', () => {
        state.showTournamentSetup = true;
        state.tournamentSelectedIds = [];
        const nameInput = document.getElementById('tournamentNameInput');
        if (nameInput) nameInput.value = '';
        renderTournament();
    });

    document.getElementById('tournamentIncrementToggle')?.addEventListener('change', (e) => {
        state.tournamentIncrementEnabled = e.target.checked;
        localStorage.setItem('chessClockTournamentIncrementEnabled', String(state.tournamentIncrementEnabled));
        const incInput = document.getElementById('tournamentIncrementSeconds');
        if (incInput) incInput.disabled = !state.tournamentIncrementEnabled;
    });

    document.getElementById('tournamentIncrementSeconds')?.addEventListener('input', () => {
        const input = document.getElementById('tournamentIncrementSeconds');
        state.tournamentIncrementSeconds = Math.min(60, Math.max(0, parseInt(input.value, 10) || 0));
        localStorage.setItem('chessClockTournamentIncrement', String(state.tournamentIncrementSeconds));
    });

    document.getElementById('createTournamentBtn')?.addEventListener('click', () => {
        const chosen = state.tournamentSelectedIds.map(id => getPlayerById(id)).filter(Boolean);
        if (chosen.length < 3 || chosen.length > TOURNAMENT_MAX_PLAYERS) return;
        const selectedPlayers = chosen.map(p => ({ id: p.id, name: p.name }));
        const timeMin = Math.max(0, parseInt(document.getElementById('tournamentTimeMin').value, 10) || 0);
        const timeSec = Math.max(0, parseInt(document.getElementById('tournamentTimeSec').value, 10) || 0);
        const sameTimeSeconds = Math.max(1, timeMin * 60 + timeSec);
        const format = state.tournamentFormat === 'knockout' ? 'knockout' : 'round-robin';
        const nameInput = document.getElementById('tournamentNameInput');
        const tournamentName = nameInput ? nameInput.value.trim() : '';
        state.tournament = {
            id: createId(),
            name: tournamentName,
            createdAt: new Date().toISOString(),
            format,
            timeMode: state.tournamentTimeMode === 'custom' ? 'custom' : 'same',
            timeSeconds: sameTimeSeconds,
            eloEnabled: state.tournamentEloEnabled,
            incrementEnabled: state.tournamentIncrementEnabled,
            incrementSeconds: state.tournamentIncrementSeconds,
            players: selectedPlayers,
            rounds: format === 'knockout'
                ? generateKnockout(selectedPlayers, state.players)
                : generateRoundRobin(selectedPlayers)
        };
        saveTournament();
        if (nameInput) nameInput.value = '';
        state.showTournamentSetup = false;
        renderTournament();
        hooks.renderGlobalStatistics?.();
    });
}
