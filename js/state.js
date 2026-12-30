// Zentraler, veränderlicher App-Zustand (einmalig aus localStorage geladen)

export const GAME_STATE_KEY = 'chessClockActiveGame';
export const TOURNAMENT_MAX_PLAYERS = 12;

function readJSON(key, fallback) {
    try {
        const raw = localStorage.getItem(key);
        if (raw === null) return fallback;
        const parsed = JSON.parse(raw);
        return parsed === null ? fallback : parsed;
    } catch (err) {
        return fallback;
    }
}

function normalizeTournament(t) {
    if (!t || typeof t !== 'object') return t;
    if (!t.format) t.format = 'round-robin';
    if (!t.timeMode) t.timeMode = 'same';
    if (!t.timeSeconds) t.timeSeconds = 600;
    if (!t.createdAt && t.id && /^\d+$/.test(String(t.id))) {
        t.createdAt = new Date(Number(t.id)).toISOString();
    }
    return t;
}

const storedPlayers = readJSON('chessClockPlayers', []);
const players = (Array.isArray(storedPlayers) ? storedPlayers : []).map(p => ({
    wins: 0,
    losses: 0,
    draws: 0,
    ...p
}));

const storedHistory = readJSON('chessClockMatchHistory', []);
const matchHistory = Array.isArray(storedHistory) ? storedHistory : [];

const tournament = normalizeTournament(readJSON('chessClockTournament', null));
const storedTournamentHistory = readJSON('chessClockTournamentHistory', []);
let tournamentHistory = Array.isArray(storedTournamentHistory) ? storedTournamentHistory : [];
tournamentHistory.forEach(normalizeTournament);
if (tournament && !tournamentHistory.some(t => t.id === tournament.id)) {
    tournamentHistory.unshift(JSON.parse(JSON.stringify(tournament)));
    localStorage.setItem('chessClockTournamentHistory', JSON.stringify(tournamentHistory));
}

function parseIntOr(value, fallback) {
    const n = parseInt(value, 10);
    return Number.isNaN(n) ? fallback : n;
}

function parseFloatOr(value, fallback) {
    const n = parseFloat(value);
    return Number.isNaN(n) ? fallback : n;
}

function readBool(key, fallback) {
    const raw = localStorage.getItem(key);
    return raw !== null ? raw === 'true' : fallback;
}

export const state = {
    // Timer
    startTime1: 600,
    startTime2: 600,
    time1: 600,
    time2: 600,
    moves1: 0,
    moves2: 0,
    activePlayer: null,
    player1Color: null,
    player2Color: null,
    coinTossWhite: null,
    timerInterval: null,
    isPaused: false,
    matchScored: false,
    gameElapsedSeconds: 0,
    currentTurnElapsedSeconds: 0,
    moveLog: [],

    // Spieler & Historie
    players,
    matchHistory,
    currentProfilePlayerId: null,
    statsReturnMenu: 'playersMenu',
    editingPlayerId: null,
    pendingDeleteId: null,
    choosingForSlot: 1,
    pendingPlayerChoice: null,
    pendingPasswordContext: 'play',

    // Elo/Optionen
    selectedPlayer1Id: null,
    selectedPlayer2Id: null,
    isEloEnabled: readBool('chessClockEloEnabled', true),
    eloChartCount: '20',
    eloChartPeriod: 'all',
    historyFilters: {
        onlyTournaments: false,
        onlyRated: false,
        playerId: ''
    },

    // Turnier
    tournament,
    tournamentHistory,
    currentArchiveTournamentId: null,
    currentArchiveMatchId: null,
    activeTournamentMatchId: null,
    tournamentSelectedIds: [],
    showTournamentSetup: false,
    tournamentEloEnabled: true,
    tournamentFormat: 'round-robin',
    tournamentTimeMode: 'same',
    pendingTournamentMatchId: null,
    lastTournamentCustomTime: parseIntOr(localStorage.getItem('chessClockTournamentCustomTime'), 600),
    lastTournamentCustomTimeA: 600,
    lastTournamentCustomTimeB: 600,

    // Einstellungen
    soundPack: ['standard', 'wood', 'digital', 'tournament'].includes(localStorage.getItem('chessClockSoundPack'))
        ? localStorage.getItem('chessClockSoundPack')
        : 'standard',
    tickVolume: parseFloatOr(localStorage.getItem('chessClockTickVolume'), 0.5),
    clickVolume: parseFloatOr(localStorage.getItem('chessClockVolume'), 0.5),
    isVibrateEnabled: readBool('chessClockVibrate', true),
    isMenuAnimationEnabled: localStorage.getItem('chessClockMenuAnimation') !== 'false',
    currentTheme: localStorage.getItem('chessClockTheme') || 'chess',
    isTickEnabled: readBool('chessClockTickSound', true),
    isLowTimeSoundEnabled: readBool('chessClockLowTimeSound', true),

    // Fischer-Inkrement
    playIncrementEnabled: localStorage.getItem('chessClockPlayIncrementEnabled') === 'true',
    playIncrementSeconds: parseIntOr(localStorage.getItem('chessClockPlayIncrement'), 5),
    currentIncrementSeconds: 0,
    tournamentIncrementEnabled: localStorage.getItem('chessClockTournamentIncrementEnabled') === 'true',
    tournamentIncrementSeconds: parseIntOr(localStorage.getItem('chessClockTournamentIncrement'), 5),

    // Laufende Partie
    pendingResumeState: null,
    // Lokales Schachspiel aktiv (für Ergebnis-/Wertungslogik)
    chessMatchActive: false
};

state.lastTournamentCustomTimeA = parseIntOr(
    localStorage.getItem('chessClockTournamentCustomTimeA'),
    state.lastTournamentCustomTime
);
state.lastTournamentCustomTimeB = parseIntOr(
    localStorage.getItem('chessClockTournamentCustomTimeB'),
    state.lastTournamentCustomTime
);
