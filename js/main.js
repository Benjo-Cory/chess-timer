// Einstiegspunkt: initialisiert alle Module, Navigation und Sprache

import { state } from './state.js';
import { hooks } from './hooks.js';
import { applyLanguage } from '../i18n.js';
import { initSettings } from './settings.js';
import { initPlayers } from './players.js';
import { initStatistics } from './statistics.js';
import { initHistory } from './history.js';
import { initTournament } from './tournament.js';
import { initResults } from './results.js';
import { initBackup } from './backup.js';
import { initAnimations } from './animations.js';
import { initAccessibility } from './accessibility.js';
import { initMinigames } from './minigames.js';
import { initNotationTrainer } from './notationTrainer.js';
import { initChess } from './chess.js';
import { initCoinToss } from './cointoss.js';
import { initTimer } from './timer.js';

function initMainNavigation() {
    document.getElementById('statsMenuBtn')?.addEventListener('click', () => {
        hooks.renderPlayersList?.();
        hooks.renderGlobalStatistics?.();
        document.getElementById('mainMenu').style.display = 'none';
        document.getElementById('playersMenu').style.display = 'flex';
    });

    document.getElementById('personsMenuBtn')?.addEventListener('click', () => {
        hooks.renderPlayersList?.();
        document.getElementById('mainMenu').style.display = 'none';
        document.getElementById('addPlayerModal').style.display = 'flex';
    });

    document.getElementById('backFromAddPlayerBtn')?.addEventListener('click', () => {
        document.getElementById('addPlayerModal').style.display = 'none';
        document.getElementById('mainMenu').style.display = 'flex';
    });

    document.getElementById('backFromPlayersBtn')?.addEventListener('click', () => {
        document.getElementById('playersMenu').style.display = 'none';
        document.getElementById('mainMenu').style.display = 'flex';
    });

    const statsSubViews = [
        { btn: 'statsEloBtn', view: 'eloRankingModal', render: () => hooks.renderGlobalStatistics?.() },
        { btn: 'statsTournamentBtn', view: 'tournamentStatsModal', render: () => hooks.renderGlobalStatistics?.() },
        { btn: 'statsProfilesBtn', view: 'playerProfilesModal', render: () => hooks.renderPlayersList?.() }
    ];
    statsSubViews.forEach(({ btn, view, render }) => {
        document.getElementById(btn)?.addEventListener('click', () => {
            render();
            document.getElementById('playersMenu').style.display = 'none';
            document.getElementById(view).style.display = 'flex';
        });
    });

    [
        { back: 'backFromEloRankingBtn', view: 'eloRankingModal' },
        { back: 'backFromTournamentStatsBtn', view: 'tournamentStatsModal' },
        { back: 'backFromProfilesBtn', view: 'playerProfilesModal' }
    ].forEach(({ back, view }) => {
        document.getElementById(back)?.addEventListener('click', () => {
            document.getElementById(view).style.display = 'none';
            hooks.renderGlobalStatistics?.();
            document.getElementById('playersMenu').style.display = 'flex';
        });
    });
}

function initHooks() {
    hooks.refreshAfterHistoryChange = () => {
        hooks.renderGlobalStatistics?.();
        hooks.renderMatchHistory?.();
        hooks.refreshTournamentHistoryViews?.();
        hooks.renderPlayersList?.();
        if (state.currentProfilePlayerId) hooks.renderPlayerStats?.();
        hooks.updateSelectedPlayerButtons?.();
        if (state.tournament) hooks.renderTournament?.();
    };
}

function boot() {
    initSettings();
    initPlayers();
    initStatistics();
    initHistory();
    initTournament();
    initResults();
    initBackup();
    initAnimations();
    initMainNavigation();
    initHooks();
    initMinigames();
    initNotationTrainer();
    initChess();
    initCoinToss();
    initAccessibility();
    initTimer();
    applyLanguage();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
} else {
    boot();
}
