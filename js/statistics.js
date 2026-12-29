// Globale Statistik-Ansicht: Farb-Siegquote, Dauer, Elo-Rangliste, Turnier-Statistik

import { state } from './state.js';
import { escapeHtml, formatDuration, formatPlayerStats, playerNameHtml, playerNameWithStreakHtml, getPlayerById } from './core.js';
import {
    computeColorStats,
    computeAverageDuration,
    getEloRanking,
    computeTournamentStats
} from './logic/stats.js';
import { hooks } from './hooks.js';
import { t } from '../i18n.js';

function colorSummary(record) {
    return `${record.winRate}% (${record.wins}S / ${record.draws}U / ${record.losses}N)`;
}

export function renderGlobalStatistics() {
    const globalBox = document.getElementById('globalStatsBox');
    if (globalBox) {
        const colors = computeColorStats(state.matchHistory);
        const duration = computeAverageDuration(state.matchHistory);
        const durationText = duration.count > 0
            ? t('dauerMitAnzahl', { duration: formatDuration(duration.averageSeconds), count: duration.count })
            : t('keineDauerDaten');

        globalBox.innerHTML = `
            <div class="stat-row"><span>${escapeHtml(t('siegquoteNachFarbe'))}</span><strong></strong></div>
            ${colors.countedMatches === 0
                ? `<p class="menu-label stats-empty-note">${escapeHtml(t('keineFarbdaten'))}</p>`
                : `<div class="stat-row"><span>${escapeHtml(t('farbeWeiss'))}</span><strong>${escapeHtml(colorSummary(colors.white))}</strong></div>
                   <div class="stat-row"><span>${escapeHtml(t('farbeSchwarz'))}</span><strong>${escapeHtml(colorSummary(colors.black))}</strong></div>`}
            <div class="stat-row"><span>${escapeHtml(t('durchschnittlichePartiedauer'))}</span><strong>${escapeHtml(durationText)}</strong></div>
        `;
    }

    const rankingList = document.getElementById('eloRankingList');
    if (rankingList) {
        const ranking = getEloRanking(state.players);
        rankingList.innerHTML = '';
        if (ranking.length === 0) {
            rankingList.innerHTML = `<p class="menu-label">${escapeHtml(t('keinePersonen'))}</p>`;
        } else {
            ranking.forEach(p => {
                const row = document.createElement('button');
                row.type = 'button';
                row.className = 'ranking-row';
                row.dataset.playerId = p.id;
                const fullPlayer = getPlayerById(p.id) || p;
                row.innerHTML = `
                    <span class="ranking-position">#${p.rank}</span>
                    <span class="ranking-name">${playerNameWithStreakHtml(fullPlayer)}</span>
                    <span class="ranking-stats">${escapeHtml(formatPlayerStats(p))}</span>
                    <span class="player-elo-badge">${p.elo} Elo</span>
                `;
                rankingList.appendChild(row);
            });
        }
    }

    const tournamentBox = document.getElementById('tournamentStatsBox');
    if (tournamentBox) {
        const stats = computeTournamentStats(state.tournamentHistory, state.matchHistory);
        if (stats.tournamentsCount === 0 && stats.matchesCount === 0) {
            tournamentBox.innerHTML = `<p class="menu-label stats-empty-note">${escapeHtml(t('keineTurnierStatistik'))}</p>`;
        } else {
            const overview = t('turnierStatistikUebersicht', {
                tournaments: stats.tournamentsCount,
                matches: stats.matchesCount
            });
            const displayName = (entry) => playerNameHtml((entry.id && getPlayerById(entry.id)) || entry);
            const mostWinsLines = stats.mostWins.slice(0, 3).map(p => `
                <div class="stat-row">
                    <span>${displayName(p)}</span>
                    <strong>${escapeHtml(t('turnierStatSiege', { wins: p.wins, balance: p.balance }))}</strong>
                </div>
            `).join('');
            const bestRecordLines = stats.bestRecord.slice(0, 3).map(p => `
                <div class="stat-row">
                    <span>${displayName(p)}</span>
                    <strong>${escapeHtml(t('turnierStatBilanz', {
                        wins: p.wins,
                        draws: p.draws,
                        losses: p.losses,
                        balance: p.balance
                    }))}</strong>
                </div>
            `).join('');
            tournamentBox.innerHTML = `
                <div class="stat-row"><span>${escapeHtml(t('turnierGesamt'))}</span><strong>${escapeHtml(overview)}</strong></div>
                ${stats.mostWins.length
                    ? `<h4 class="stats-subheading">${escapeHtml(t('meisteTurniersiege'))}</h4>${mostWinsLines}`
                    : ''}
                ${stats.bestRecord.length
                    ? `<h4 class="stats-subheading">${escapeHtml(t('besteTurnierbilanz'))}</h4>${bestRecordLines}`
                    : ''}
            `;
        }
    }
}

export function initStatistics() {
    const rankingList = document.getElementById('eloRankingList');
    if (rankingList) {
        rankingList.addEventListener('click', (e) => {
            const row = e.target.closest('.ranking-row');
            if (!row) return;
            hooks.openPlayerStats?.(row.dataset.playerId, 'eloRankingModal');
        });
    }
    hooks.renderGlobalStatistics = renderGlobalStatistics;
    renderGlobalStatistics();
}
