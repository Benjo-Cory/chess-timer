// Reine Statistik-Funktionen (Farb-Siegquote, Dauer, Rangliste, Turnierstatistik)

import { getMatchSide } from './elo.js';
import { getTournamentWinner } from './tournament.js';

function emptyColorRecord() {
    return { games: 0, wins: 0, draws: 0, losses: 0 };
}

export function winRatePercent(wins, games) {
    if (!games) return 0;
    return Math.round((wins / games) * 1000) / 10;
}

function addColorResult(record, score) {
    record.games++;
    if (score === 1) record.wins++;
    else if (score === 0) record.losses++;
    else record.draws++;
}

function finalizeColorRecord(record) {
    return {
        ...record,
        winRate: winRatePercent(record.wins, record.games)
    };
}

export function computeColorStats(matchHistory) {
    const white = emptyColorRecord();
    const black = emptyColorRecord();
    let countedMatches = 0;

    (matchHistory || []).forEach(entry => {
        if (!entry) return;
        if (entry.p1Color !== 'white' && entry.p1Color !== 'black') return;
        if (typeof entry.scoreP1 !== 'number') return;
        countedMatches++;

        if (entry.scoreP1 === 0.5) {
            addColorResult(white, 0.5);
            addColorResult(black, 0.5);
            return;
        }
        const p1Won = entry.scoreP1 === 1;
        const whiteWon = (entry.p1Color === 'white') === p1Won;
        addColorResult(white, whiteWon ? 1 : 0);
        addColorResult(black, whiteWon ? 0 : 1);
    });

    return {
        white: finalizeColorRecord(white),
        black: finalizeColorRecord(black),
        countedMatches
    };
}

export function computeAverageDuration(matchHistory) {
    let count = 0;
    let totalSeconds = 0;
    (matchHistory || []).forEach(entry => {
        if (!entry) return;
        const d = entry.durationSeconds;
        if (typeof d !== 'number' || !Number.isFinite(d) || d <= 0) return;
        count++;
        totalSeconds += d;
    });
    return {
        averageSeconds: count > 0 ? totalSeconds / count : 0,
        count,
        totalSeconds
    };
}

export function computePlayerMatchBreakdown(matchHistory, player) {
    const white = emptyColorRecord();
    const black = emptyColorRecord();
    let durationCount = 0;
    let durationTotal = 0;

    (matchHistory || []).forEach(entry => {
        if (!entry) return;
        const side = getMatchSide(entry, player);
        if (side === null) return;

        if (typeof entry.durationSeconds === 'number' &&
            Number.isFinite(entry.durationSeconds) &&
            entry.durationSeconds > 0) {
            durationCount++;
            durationTotal += entry.durationSeconds;
        }

        if (entry.p1Color !== 'white' && entry.p1Color !== 'black') return;
        if (typeof entry.scoreP1 !== 'number') return;
        const playerColor = side === 1
            ? entry.p1Color
            : (entry.p1Color === 'white' ? 'black' : 'white');
        const score = side === 1 ? entry.scoreP1 : 1 - entry.scoreP1;
        addColorResult(playerColor === 'white' ? white : black, score);
    });

    return {
        color: {
            white: finalizeColorRecord(white),
            black: finalizeColorRecord(black)
        },
        duration: {
            averageSeconds: durationCount > 0 ? durationTotal / durationCount : 0,
            count: durationCount
        }
    };
}

export function computeHeadToHead(matchHistory, p1, p2) {
    let wins = 0;
    let draws = 0;
    let losses = 0;

    (matchHistory || []).forEach(entry => {
        if (!entry) return;
        let p1Side = null;
        if (entry.p1Id || entry.p2Id) {
            if (entry.p1Id === p1.id && entry.p2Id === p2.id) p1Side = 1;
            else if (entry.p1Id === p2.id && entry.p2Id === p1.id) p1Side = 2;
        } else {
            if (entry.p1Name === p1.name && entry.p2Name === p2.name) p1Side = 1;
            else if (entry.p1Name === p2.name && entry.p2Name === p1.name) p1Side = 2;
        }
        if (p1Side === null) return;

        const p1Score = p1Side === 1 ? entry.scoreP1 : 1 - entry.scoreP1;
        if (p1Score === 1) wins++;
        else if (p1Score === 0) losses++;
        else draws++;
    });

    return { wins, draws, losses };
}

export function getEloRanking(players) {
    return [...(players || [])]
        .filter(Boolean)
        .sort((a, b) => (b.elo || 0) - (a.elo || 0) || String(a.name).localeCompare(String(b.name)))
        .map((p, idx) => ({
            rank: idx + 1,
            id: p.id,
            name: p.name,
            elo: p.elo || 0,
            wins: p.wins || 0,
            draws: p.draws || 0,
            losses: p.losses || 0
        }));
}

function ensureTournamentPlayer(map, id, name) {
    const key = id ? `id:${id}` : `name:${name || ''}`;
    if (!map.has(key)) {
        map.set(key, {
            key,
            id: id || null,
            name: name || '',
            wins: 0,
            draws: 0,
            losses: 0,
            points: 0,
            tournamentsWon: 0
        });
    }
    const entry = map.get(key);
    if (name) entry.name = name;
    return entry;
}

export function computeTournamentStats(tournamentHistory, matchHistory) {
    const history = Array.isArray(tournamentHistory) ? tournamentHistory : [];
    const byPlayer = new Map();
    let countedMatches = 0;

    (matchHistory || []).forEach(entry => {
        if (!entry || entry.tournament !== true) return;
        if (typeof entry.scoreP1 !== 'number') return;
        const p1 = ensureTournamentPlayer(byPlayer, entry.p1Id, entry.p1Name);
        const p2 = ensureTournamentPlayer(byPlayer, entry.p2Id, entry.p2Name);
        countedMatches++;

        if (entry.scoreP1 === 1) {
            p1.wins++;
            p1.points += 1;
            p2.losses++;
        } else if (entry.scoreP1 === 0) {
            p2.wins++;
            p2.points += 1;
            p1.losses++;
        } else {
            p1.draws++;
            p2.draws++;
            p1.points += 0.5;
            p2.points += 0.5;
        }
    });

    let completedTournaments = 0;
    history.forEach(tour => {
        if (!tour) return;
        const winner = getTournamentWinner(tour);
        if (!winner) return;
        completedTournaments++;
        let winnerEntry = null;
        if (winner.id) {
            winnerEntry = byPlayer.get(`id:${winner.id}`) || null;
        }
        if (!winnerEntry) {
            for (const candidate of byPlayer.values()) {
                if (candidate.name === winner.name) {
                    winnerEntry = candidate;
                    break;
                }
            }
        }
        if (!winnerEntry) {
            winnerEntry = ensureTournamentPlayer(byPlayer, winner.id, winner.name);
        }
        winnerEntry.tournamentsWon++;
    });

    const players = [...byPlayer.values()].map(p => {
        const games = p.wins + p.draws + p.losses;
        return {
            ...p,
            games,
            balance: p.wins - p.losses,
            winRate: winRatePercent(p.wins, games)
        };
    });

    const withGames = players.filter(p => p.games > 0);
    const mostWins = [...withGames]
        .sort((a, b) =>
            b.wins - a.wins ||
            b.balance - a.balance ||
            b.winRate - a.winRate ||
            a.name.localeCompare(b.name)
        )
        .slice(0, 5);
    const bestRecord = [...withGames]
        .sort((a, b) =>
            b.balance - a.balance ||
            b.wins - a.wins ||
            a.losses - b.losses ||
            b.winRate - a.winRate ||
            a.name.localeCompare(b.name)
        )
        .slice(0, 5);

    return {
        tournamentsCount: history.length,
        completedTournaments,
        matchesCount: countedMatches,
        players,
        mostWins,
        bestRecord
    };
}
