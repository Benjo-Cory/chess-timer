// Formatierung, Storage-Helfer und kleine DOM-Helfer

import { state } from './state.js';
import { normalizeAvatarImage } from './logic/avatars.js';
import { getWinStreak, formatStreakBadge } from './logic/streak.js';
import { t, getEffectiveLanguage } from '../i18n.js';

let idCounter = 0;

// Kollisionsfreie IDs auch bei mehreren Aktionen innerhalb derselben Millisekunde
export function createId() {
    idCounter += 1;
    return `${Date.now().toString(36)}-${idCounter.toString(36)}`;
}

export function savePlayers() {
    localStorage.setItem('chessClockPlayers', JSON.stringify(state.players));
}

export function saveMatchHistory() {
    localStorage.setItem('chessClockMatchHistory', JSON.stringify(state.matchHistory));
}

export function saveTournamentHistory() {
    localStorage.setItem('chessClockTournamentHistory', JSON.stringify(state.tournamentHistory));
}

export function saveTournament() {
    if (state.tournament) {
        localStorage.setItem('chessClockTournament', JSON.stringify(state.tournament));
        const snapshot = JSON.parse(JSON.stringify(state.tournament));
        const idx = state.tournamentHistory.findIndex(t => t.id === state.tournament.id);
        if (idx >= 0) {
            state.tournamentHistory[idx] = snapshot;
        } else {
            state.tournamentHistory.unshift(snapshot);
        }
        saveTournamentHistory();
    } else {
        localStorage.removeItem('chessClockTournament');
    }
}

export function getPlayerById(id) {
    if (id === null || id === undefined) return null;
    return state.players.find(p => p.id === id) || null;
}

export function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export function formatPlayerStats(p) {
    return t('statsShort', {
        wins: p.wins || 0,
        draws: p.draws || 0,
        losses: p.losses || 0
    });
}

// Name als reiner Text für Meldungen (ohne Profilbild)
export function formatPlayerName(p) {
    return p ? String(p.name ?? '') : '';
}

export function getPlayerAvatarImage(p) {
    return p ? normalizeAvatarImage(p.avatarImage) : '';
}

// Name mit optionalem Profilbild als HTML (Name wird escaped, Bild-Data-URL validiert)
export function playerNameHtml(p) {
    if (!p) return '';
    const avatar = getPlayerAvatarImage(p);
    const avatarHtml = avatar ? `<img class="player-avatar-img" src="${avatar}" alt="" aria-hidden="true">` : '';
    return `${avatarHtml}${escapeHtml(p.name)}`;
}

// Name mit Profilbild und Sieges-Serien-Flamme (ab 3 Siegen in Folge)
export function playerNameWithStreakHtml(p) {
    if (!p) return '';
    const base = playerNameHtml(p);
    const streak = getWinStreak(state.matchHistory, p);
    const badge = formatStreakBadge(streak);
    if (!badge) return base;
    const title = escapeHtml(t('siegesSerieTooltip', { count: streak }));
    return `${base} <span class="streak-badge" title="${title}" aria-label="${title}">${escapeHtml(badge)}</span>`;
}

export function formatSigned(n) {
    const value = Number(n) || 0;
    return value >= 0 ? `+${value}` : `${value}`;
}

export function formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatClockTime(seconds) {
    if (seconds > 0 && seconds < 10) {
        const totalTenths = Math.floor(seconds * 10);
        const secs = Math.floor(totalTenths / 10);
        const tenths = totalTenths % 10;
        return `${String(secs).padStart(2, '0')}.${tenths}`;
    }
    const whole = Math.max(0, Math.ceil(seconds));
    const mins = Math.floor(whole / 60);
    const secs = whole % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDuration(seconds) {
    const total = Math.max(0, Math.round(Number(seconds) || 0));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (h > 0) {
        return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatHistoryDate(dateStr) {
    const date = new Date(dateStr);
    if (isNaN(date)) return '';
    const lang = getEffectiveLanguage() === 'de' ? 'de-DE' : 'en-US';
    return date.toLocaleString(lang, { dateStyle: 'short', timeStyle: 'short' });
}

export function getTournamentCreatedAt(tour) {
    if (!tour) return '';
    if (tour.createdAt && !isNaN(new Date(tour.createdAt))) return tour.createdAt;
    if (tour.id && /^\d+$/.test(String(tour.id))) {
        const d = new Date(Number(tour.id));
        if (!isNaN(d)) return d.toISOString();
    }
    return '';
}

export function getMatchPlayedAt(tour, match) {
    if (!match) return '';
    if (match.playedAt) return match.playedAt;
    if (tour && tour.id) {
        const entry = state.matchHistory.find(e =>
            e.tournamentId === tour.id &&
            e.p1Name === match.aName &&
            e.p2Name === match.bName
        );
        if (entry && entry.date) return entry.date;
    }
    return '';
}

export function appendDetailRow(box, label, value) {
    const row = document.createElement('div');
    row.className = 'stat-row';
    const labelSpan = document.createElement('span');
    labelSpan.textContent = label;
    const valueStrong = document.createElement('strong');
    valueStrong.textContent = value;
    row.append(labelSpan, valueStrong);
    box.appendChild(row);
}

export function applyTheme(themeName) {
    document.body.classList.remove('theme-wood', 'theme-amoled');
    if (themeName === 'wood') document.body.classList.add('theme-wood');
    if (themeName === 'amoled') document.body.classList.add('theme-amoled');
    localStorage.setItem('chessClockTheme', themeName);
}

export function prefersReducedMotion() {
    return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

// Macht ein nicht-natives Element per Tastatur bedienbar (Enter/Leertaste).
export function makeKeyboardButton(el) {
    if (!el) return;
    if (!el.hasAttribute('tabindex')) el.tabIndex = 0;
    if (!el.hasAttribute('role')) el.setAttribute('role', 'button');
}
