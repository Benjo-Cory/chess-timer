import test from 'node:test';
import assert from 'node:assert/strict';
import {
    nextPowerOfTwo,
    getSeedOrder,
    generateKnockout,
    propagateKnockoutWinners,
    getKnockoutChampion,
    generateRoundRobin,
    computeTournamentStandings,
    getTournamentWinner,
    renamePlayerInTournament,
    getMatchWinner
} from '../js/logic/tournament.js';

test('Turnier: nächste Zweierpotenz und Setzreihenfolge', () => {
    assert.equal(nextPowerOfTwo(3), 4);
    assert.equal(nextPowerOfTwo(5), 8);
    assert.equal(nextPowerOfTwo(8), 8);
    assert.deepEqual(getSeedOrder(4), [1, 4, 2, 3]);
    assert.deepEqual(getSeedOrder(8), [1, 8, 4, 5, 2, 7, 3, 6]);
});

test('K.-o.-Baum: Freilose, Weiterkommen und Sieger', () => {
    const selected = [
        { id: 'p1', name: 'A' },
        { id: 'p2', name: 'B' },
        { id: 'p3', name: 'C' },
        { id: 'p4', name: 'D' },
        { id: 'p5', name: 'E' }
    ];
    const players = [
        { id: 'p1', elo: 500 },
        { id: 'p2', elo: 400 },
        { id: 'p3', elo: 300 },
        { id: 'p4', elo: 200 },
        { id: 'p5', elo: 100 }
    ];
    const tour = { format: 'knockout', rounds: generateKnockout(selected, players) };
    assert.equal(tour.rounds.length, 3);
    assert.equal(tour.rounds[0].length, 4);
    assert.equal(tour.rounds[0].filter(m => m.isBye).length, 3);
    assert.equal(tour.rounds[0][0].aId, 'p1');
    assert.equal(tour.rounds[0][0].result, 'a');
    assert.equal(tour.rounds[0][2].aId, 'p2');
    assert.equal(tour.rounds[0][3].aId, 'p3');

    const realMatch = tour.rounds[0].find(m => !m.isBye);
    assert.deepEqual(new Set([realMatch.aId, realMatch.bId]), new Set(['p4', 'p5']));
    realMatch.result = 'a';
    propagateKnockoutWinners(tour);
    assert.equal(tour.rounds[1][0].aId, 'p1');
    assert.equal(tour.rounds[1][0].bId, 'p4');

    tour.rounds[1][0].result = 'b'; // D schlägt A
    tour.rounds[1][1].result = 'a'; // B schlägt C
    propagateKnockoutWinners(tour);
    assert.equal(tour.rounds[2][0].aId, 'p4');
    assert.equal(tour.rounds[2][0].bId, 'p2');
    tour.rounds[2][0].result = 'a';
    assert.deepEqual(getKnockoutChampion(tour), { id: 'p4', name: 'D' });
});

test('Round-Robin: jede Paarung genau einmal, auch bei ungerader Spielerzahl', () => {
    const players4 = ['a', 'b', 'c', 'd'].map((id, i) => ({ id, name: `P${i + 1}` }));
    const rounds4 = generateRoundRobin(players4);
    assert.equal(rounds4.length, 3);
    assert.equal(rounds4.every(r => r.length === 2), true);
    const pairs = new Set();
    rounds4.flat().forEach(m => {
        const key = [m.aId, m.bId].sort().join('-');
        pairs.add(key);
        assert.ok(m.id && m.round && m.result === null);
    });
    assert.equal(pairs.size, 6);

    const players3 = ['a', 'b', 'c'].map((id, i) => ({ id, name: `P${i + 1}` }));
    const rounds3 = generateRoundRobin(players3);
    assert.equal(rounds3.length, 3);
    assert.equal(rounds3.flat().length, 3);
    assert.equal(new Set(rounds3.flat().map(m => [m.aId, m.bId].sort().join('-'))).size, 3);
});

test('Round-Robin: Tabelle nach Punkten, Buchholz und Siegen', () => {
    const players = [
        { id: 'a', name: 'A' },
        { id: 'b', name: 'B' },
        { id: 'c', name: 'C' }
    ];
    const rounds = generateRoundRobin(players);
    const matchBetween = (x, y) => rounds.flat().find(m =>
        (m.aId === x && m.bId === y) || (m.aId === y && m.bId === x)
    );
    const setResult = (match, winnerId) => {
        match.result = match.aId === winnerId ? 'a' : 'b';
    };
    setResult(matchBetween('a', 'b'), 'a');
    setResult(matchBetween('a', 'c'), 'a');
    const bc = matchBetween('b', 'c');
    bc.result = 'draw';

    const tour = { format: 'round-robin', players, rounds };
    const { stats, allDone } = computeTournamentStandings(tour);
    assert.equal(allDone, true);
    assert.equal(stats[0].id, 'a');
    assert.equal(stats[0].points, 2);
    assert.equal(stats[1].id, 'b');
    assert.equal(stats[1].points, 0.5);
    assert.equal(stats[2].id, 'c');
    assert.equal(stats[0].buchholz, 1);
    assert.equal(getTournamentWinner(tour).id, 'a');

    bc.result = null;
    const open = computeTournamentStandings(tour);
    assert.equal(open.allDone, false);
    assert.equal(getTournamentWinner(tour), null);
});

test('Turnier: Umbenennen aktualisiert Teilnehmer und alle Runden', () => {
    const tour = {
        players: [{ id: 'p1', name: 'Alt' }, { id: 'p2', name: 'B' }],
        rounds: [[{ aId: 'p1', aName: 'Alt', bId: 'p2', bName: 'B' }, { aId: 'p2', aName: 'B', bId: 'p1', bName: 'Alt' }]]
    };
    renamePlayerInTournament(tour, 'p1', 'Neu');
    assert.equal(tour.players[0].name, 'Neu');
    assert.equal(tour.rounds[0][0].aName, 'Neu');
    assert.equal(tour.rounds[0][1].bName, 'Neu');
    assert.equal(tour.players[1].name, 'B');
});

test('getMatchWinner liefert nur bei Ergebnis einen Sieger', () => {
    assert.equal(getMatchWinner({ aId: 'a', aName: 'A', bId: 'b', bName: 'B', result: null }), null);
    assert.deepEqual(getMatchWinner({ aId: 'a', aName: 'A', bId: 'b', bName: 'B', result: 'b' }), { id: 'b', name: 'B' });
    assert.equal(getMatchWinner({ aId: 'a', bId: 'b', result: 'draw' }), null);
});
