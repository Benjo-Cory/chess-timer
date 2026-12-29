import test from 'node:test';
import assert from 'node:assert/strict';
import {
    computeColorStats,
    computeAverageDuration,
    computePlayerMatchBreakdown,
    computeHeadToHead,
    getEloRanking,
    computeTournamentStats
} from '../js/logic/stats.js';

test('Statistik: Siegquote nach Farbe', () => {
    const history = [
        { p1Color: 'white', scoreP1: 1 },  // Weiß gewinnt
        { p1Color: 'white', scoreP1: 0 },  // Schwarz gewinnt
        { p1Color: 'white', scoreP1: 0.5 }, // Remis
        { p1Color: 'white', scoreP1: 1 },  // Weiß gewinnt
        { p1Color: 'black', scoreP1: 1 },  // Schwarz gewinnt (p1 ist Schwarz)
        { p1Color: 'white', scoreP1: 0 },  // Schwarz gewinnt
        { scoreP1: 1 }                     // alte Partie ohne Farbe -> ignoriert
    ];
    const result = computeColorStats(history);
    assert.equal(result.countedMatches, 6);
    assert.deepEqual(result.white, { games: 6, wins: 2, draws: 1, losses: 3, winRate: 33.3 });
    assert.deepEqual(result.black, { games: 6, wins: 3, draws: 1, losses: 2, winRate: 50 });
});

test('Statistik: durchschnittliche Partiedauer ignoriert fehlende/ungültige Werte', () => {
    const history = [
        { durationSeconds: 60 },
        { durationSeconds: 120 },
        {},
        { durationSeconds: 0 },
        { durationSeconds: '90' },
        { durationSeconds: 180 }
    ];
    const result = computeAverageDuration(history);
    assert.equal(result.count, 3);
    assert.equal(result.totalSeconds, 360);
    assert.equal(result.averageSeconds, 120);
});

test('Statistik: Spieler-Breakdown nach Farbe und Dauer', () => {
    const player = { id: 'a', name: 'Alice' };
    const other = { id: 'b', name: 'Bob' };
    const history = [
        { p1Id: 'a', p2Id: 'b', p1Color: 'white', scoreP1: 1, durationSeconds: 60 },
        { p1Id: 'a', p2Id: 'b', p1Color: 'white', scoreP1: 0, durationSeconds: 120 },
        { p1Id: 'b', p2Id: 'a', p1Color: 'black', scoreP1: 0, durationSeconds: 0 } // Alice ist Weiß und gewinnt (scoreP1=0)
    ];
    const result = computePlayerMatchBreakdown(history, player);
    assert.deepEqual(result.color.white, { games: 3, wins: 2, draws: 0, losses: 1, winRate: 66.7 });
    assert.deepEqual(result.color.black, { games: 0, wins: 0, draws: 0, losses: 0, winRate: 0 });
    assert.equal(result.duration.count, 2);
    assert.equal(result.duration.averageSeconds, 90);
    assert.ok(other);
});

test('Statistik: Elo-Rangliste sortiert absteigend und vergibt Ränge', () => {
    const ranking = getEloRanking([
        { id: '1', name: 'Bob', elo: 300, wins: 1, draws: 0, losses: 2 },
        { id: '2', name: 'Cara', elo: 500, wins: 3, draws: 1, losses: 0 },
        { id: '3', name: 'Alice', elo: 500, wins: 2, draws: 0, losses: 1 }
    ]);
    assert.deepEqual(ranking.map(p => [p.rank, p.name, p.elo]), [
        [1, 'Alice', 500],
        [2, 'Cara', 500],
        [3, 'Bob', 300]
    ]);
});

test('Statistik: Head-to-Head berücksichtigt beide Seiten', () => {
    const a = { id: 'a', name: 'Alice' };
    const b = { id: 'b', name: 'Bob' };
    const history = [
        { p1Id: 'a', p2Id: 'b', scoreP1: 1 },
        { p1Id: 'b', p2Id: 'a', scoreP1: 0 }, // Alice gewinnt als p2
        { p1Id: 'a', p2Id: 'b', scoreP1: 0.5 },
        { p1Id: 'a', p2Id: 'c', scoreP1: 1 }
    ];
    assert.deepEqual(computeHeadToHead(history, a, b), { wins: 2, draws: 1, losses: 0 });
});

test('Statistik: Turnier-Statistik zählt Siege, Bilanz und Turniersiege', () => {
    const tournamentHistory = [
        {
            id: 't1',
            name: 'T1',
            format: 'round-robin',
            players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }],
            rounds: [
                [{ id: 'm1', aId: 'a', bId: 'b', result: 'a' }],
                [{ id: 'm2', aId: 'b', bId: 'c', result: 'a' }],
                [{ id: 'm3', aId: 'a', bId: 'c', result: 'a' }]
            ]
        },
        {
            id: 't2',
            name: 'T2',
            format: 'knockout',
            players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }],
            rounds: [[{ id: 'm4', aId: 'a', bId: 'b', result: null }]]
        }
    ];
    const matchHistory = [
        { p1Id: 'a', p1Name: 'A', p2Id: 'b', p2Name: 'B', scoreP1: 1, tournament: true, tournamentId: 't1' },
        { p1Id: 'b', p1Name: 'B', p2Id: 'c', p2Name: 'C', scoreP1: 1, tournament: true, tournamentId: 't1' },
        { p1Id: 'a', p1Name: 'A', p2Id: 'c', p2Name: 'C', scoreP1: 1, tournament: true, tournamentId: 't1' },
        { p1Id: 'a', p1Name: 'A', p2Id: 'b', p2Name: 'B', scoreP1: 1, tournament: false }
    ];
    const result = computeTournamentStats(tournamentHistory, matchHistory);
    assert.equal(result.tournamentsCount, 2);
    assert.equal(result.completedTournaments, 1);
    assert.equal(result.matchesCount, 3);
    assert.equal(result.mostWins[0].name, 'A');
    assert.equal(result.mostWins[0].wins, 2);
    assert.equal(result.bestRecord[0].name, 'A');
    assert.equal(result.bestRecord[0].balance, 2);
    const a = result.players.find(p => p.name === 'A');
    assert.equal(a.tournamentsWon, 1);
    const c = result.players.find(p => p.name === 'C');
    assert.equal(c.balance, -2);
});
