// Historie: kombinierte Liste, Filter, Löschen einzelner Einträge, Archiv-Öffnen

import { state } from './state.js';
import {
    escapeHtml,
    formatHistoryDate,
    formatSigned,
    makeKeyboardButton
} from './core.js';
import {
    buildHistoryItems,
    filterHistoryItems,
    revertMatchEntry,
    getTournamentCreatedAt
} from './logic/history.js';
import { getTournamentWinner } from './logic/tournament.js';
import { savePlayers, saveMatchHistory, saveTournamentHistory } from './core.js';
import { hooks } from './hooks.js';
import { t } from '../i18n.js';

function populateHistoryPlayerFilter() {
    const select = document.getElementById('historyFilterPlayer');
    if (!select) return;
    const current = state.historyFilters.playerId || '';
    const players = [...state.players].sort((a, b) => a.name.localeCompare(b.name));
    select.innerHTML = '';

    const allOption = document.createElement('option');
    allOption.value = '';
    allOption.textContent = t('historyFilterAllPlayers');
    select.appendChild(allOption);

    players.forEach(p => {
        const option = document.createElement('option');
        option.value = p.id;
        option.textContent = p.name;
        select.appendChild(option);
    });

    if (current && players.some(p => p.id === current)) {
        select.value = current;
    } else {
        select.value = '';
        state.historyFilters.playerId = '';
    }
}

function syncHistoryFilterControls() {
    const onlyTournaments = document.getElementById('historyFilterTournaments');
    const onlyRated = document.getElementById('historyFilterRated');
    if (onlyTournaments) onlyTournaments.checked = Boolean(state.historyFilters.onlyTournaments);
    if (onlyRated) onlyRated.checked = Boolean(state.historyFilters.onlyRated);
    populateHistoryPlayerFilter();
}

function makeDeleteButton(label, onConfirm) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'history-delete-btn';
    btn.textContent = '🗑';
    btn.title = t('historyDeleteEntry');
    btn.setAttribute('aria-label', `${t('historyDeleteEntry')}: ${label}`);
    btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (confirm(t('historyDeleteConfirm'))) onConfirm();
    });
    return btn;
}

function buildTournamentHistoryItem(archived) {
    const item = document.createElement('div');
    item.className = 'history-item history-tournament-item';
    makeKeyboardButton(item);

    const content = document.createElement('div');
    content.className = 'history-item-content';

    const mainLine = document.createElement('div');
    const formatText = archived.format === 'knockout' ? t('formatKnockout') : t('formatRoundRobin');
    const count = archived.players ? archived.players.length : 0;
    mainLine.textContent = archived.name
        ? t('historyTournamentNamed', { name: archived.name, format: formatText, count })
        : t('historyTournamentTitle', { format: formatText, count });
    content.appendChild(mainLine);

    const statusLine = document.createElement('div');
    statusLine.className = 'history-tournament-status';
    const winner = getTournamentWinner(archived);
    statusLine.textContent = winner
        ? t('historyTournamentWinner', { name: winner.name })
        : t('tournamentRunning');
    content.appendChild(statusLine);

    const dateLine = document.createElement('div');
    dateLine.className = 'history-date';
    const dateText = formatHistoryDate(getTournamentCreatedAt(archived));
    if (dateText) dateLine.textContent = `🕒 ${dateText}`;
    content.appendChild(dateLine);

    item.appendChild(content);
    item.appendChild(makeDeleteButton(mainLine.textContent, () => deleteTournamentEntry(archived.id)));

    item.addEventListener('click', () => hooks.openTournamentArchive?.(archived.id));
    item.addEventListener('keydown', (e) => {
        if (e.target !== item) return;
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            hooks.openTournamentArchive?.(archived.id);
        }
    });
    return item;
}

function buildMatchHistoryItem(entry) {
    const item = document.createElement('div');
    item.className = 'history-item';

    const content = document.createElement('div');
    content.className = 'history-item-content';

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
    content.appendChild(mainLine);

    const meta = document.createElement('div');
    meta.className = 'history-date';
    const dateText = formatHistoryDate(entry.date);
    if (dateText) meta.textContent = `🕒 ${dateText}`;
    if (typeof entry.durationSeconds === 'number' && entry.durationSeconds > 0) {
        const mins = Math.floor(entry.durationSeconds / 60);
        const secs = Math.round(entry.durationSeconds % 60);
        meta.textContent += ` · ⏱ ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    content.appendChild(meta);

    item.appendChild(content);
    item.appendChild(makeDeleteButton(mainLine.textContent, () => deleteMatchEntry(entry.id)));
    return item;
}

function deleteMatchEntry(entryId) {
    const index = state.matchHistory.findIndex(e => e.id === entryId);
    if (index < 0) return;
    const [entry] = state.matchHistory.splice(index, 1);
    if (!entry.tournament) {
        revertMatchEntry(entry, state.players);
    }
    saveMatchHistory();
    savePlayers();
    hooks.refreshAfterHistoryChange?.();
}

function deleteTournamentEntry(tournamentId) {
    const archived = state.tournamentHistory.find(x => x.id === tournamentId);
    const label = archived ? archived.name || tournamentId : tournamentId;
    if (!archived) return;

    // Zugehörige Turnierpartien aus der Historie entfernen und Wertungen zurücknehmen
    for (let i = state.matchHistory.length - 1; i >= 0; i--) {
        const entry = state.matchHistory[i];
        if (entry && entry.tournament && entry.tournamentId === tournamentId) {
            state.matchHistory.splice(i, 1);
            revertMatchEntry(entry, state.players);
        }
    }
    state.tournamentHistory = state.tournamentHistory.filter(x => x.id !== tournamentId);
    if (state.tournament && state.tournament.id === tournamentId) {
        state.tournament = null;
        state.showTournamentSetup = true;
        localStorage.removeItem('chessClockTournament');
    }
    if (state.currentArchiveTournamentId === tournamentId) {
        state.currentArchiveTournamentId = null;
        state.currentArchiveMatchId = null;
    }
    saveMatchHistory();
    savePlayers();
    saveTournamentHistory();
    hooks.refreshAfterHistoryChange?.();
    void label;
}

export function renderMatchHistory() {
    const list = document.getElementById('matchHistoryList');
    if (!list) return;
    syncHistoryFilterControls();
    list.innerHTML = '';

    const items = buildHistoryItems(state.matchHistory, state.tournamentHistory);
    if (items.length === 0) {
        list.innerHTML = `<p class="menu-label">${escapeHtml(t('noHistory'))}</p>`;
        return;
    }

    const activePlayer = state.players.find(p => p.id === state.historyFilters.playerId) || null;
    const filtered = filterHistoryItems(items, state.historyFilters, activePlayer);
    if (filtered.length === 0) {
        list.innerHTML = `<p class="menu-label">${escapeHtml(t('historyEmptyFiltered'))}</p>`;
        return;
    }

    filtered.forEach(itemData => {
        if (itemData.type === 'tournament') {
            list.appendChild(buildTournamentHistoryItem(itemData.archived));
        } else {
            list.appendChild(buildMatchHistoryItem(itemData.entry));
        }
    });
}

export function initHistory() {
    hooks.renderMatchHistory = renderMatchHistory;
    hooks.deleteMatchEntry = deleteMatchEntry;

    document.getElementById('historyMenuBtn')?.addEventListener('click', () => {
        renderMatchHistory();
        document.getElementById('mainMenu').style.display = 'none';
        document.getElementById('historyMenu').style.display = 'flex';
    });

    document.getElementById('backFromHistoryBtn')?.addEventListener('click', () => {
        document.getElementById('historyMenu').style.display = 'none';
        document.getElementById('mainMenu').style.display = 'flex';
    });

    document.getElementById('historyFilterTournaments')?.addEventListener('change', (e) => {
        state.historyFilters.onlyTournaments = e.target.checked;
        renderMatchHistory();
    });
    document.getElementById('historyFilterRated')?.addEventListener('change', (e) => {
        state.historyFilters.onlyRated = e.target.checked;
        renderMatchHistory();
    });
    document.getElementById('historyFilterPlayer')?.addEventListener('change', (e) => {
        state.historyFilters.playerId = e.target.value;
        renderMatchHistory();
    });
}
