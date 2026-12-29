import test from 'node:test';
import assert from 'node:assert/strict';
import {
    buildHistoryItems,
    filterHistoryItems,
    revertMatchEntry
} from '../js/logic/history.js';

const playerAlice = { id: 'a', name: 'Alice' };
const playerBob = { id: 'b', name: 'Bob' };

function makeFixtures() {
    const matchHistory = [
        {
            id: 'new',
            date: '2026-03-10T12:00:00.000Z',
            p1Id: 'a', p1Name: 'Alice', p2Id: 'b', p2Name: 'Bob',
            scoreP1: 1, rated: true
        },
        {
            id: 'old',
            date: '2026-03-01T12:00:00.000Z',
            p1Id: 'b', p1Name: 'Bob', p2Id: 'c', p2Name: 'Cara',
            scoreP1: 0.5, rated: false
        },
        {
            id: 'tour-match',
            date: '2026-03-05T12:00:00.000Z',
            p1Id: 'a', p1Name: 'Alice', p2Id: 'c', p2Name: 'Cara',
            scoreP1: 1, rated: true, tournament: true, tournamentId: 't-rated'
        }
    ];
    const tournamentHistory = [
        {
            id: 't-rated',
            name: 'Rated Cup',
            format: 'round-robin',
            createdAt: '2026-03-05T10:00:00.000Z',
            eloEnabled: true,
            players: [{ id: 'a', name: 'Alice' }, { id: 'c', name: 'Cara' }],
            rounds: []
        },
        {
            id: 't-unrated',
            name: 'Fun Cup',
            format: 'knockout',
            createdAt: '2026-02-01T10:00:00.000Z',
            eloEnabled: false,
            players: [{ id: 'b', name: 'Bob' }, { id: 'c', name: 'Cara' }],
            rounds: [[{ id: 'm1', aId: 'b', bId: 'c', aName: 'Bob', bName: 'Cara', result: 'a' }]]
        }
    ];
    return { matchHistory, tournamentHistory };
}

test('Historie: Einträge zusammenführen, Turnierpartien nicht doppelt listen, neueste zuerst', () => {
    const { matchHistory, tournamentHistory } = makeFixtures();
    const items = buildHistoryItems(matchHistory, tournamentHistory);
    assert.deepEqual(items.map(i => i.type === 'tournament' ? `t:${i.archived.id}` : `m:${i.entry.id}`), [
        'm:new',
        't:t-rated',
        'm:old',
        't:t-unrated'
    ]);
});

test('Historie: Filter nur Turniere, nur gewertet und bestimmter Spieler', () => {
    const { matchHistory, tournamentHistory } = makeFixtures();
    const items = buildHistoryItems(matchHistory, tournamentHistory);
    const labels = list => list.map(i => i.type === 'tournament' ? `t:${i.archived.id}` : `m:${i.entry.id}`);

    assert.deepEqual(labels(filterHistoryItems(items, { onlyTournaments: true })), [
        't:t-rated', 't:t-unrated'
    ]);
    assert.deepEqual(labels(filterHistoryItems(items, { onlyRated: true })), [
        'm:new', 't:t-rated'
    ]);
    assert.deepEqual(labels(filterHistoryItems(items, { playerId: 'a' }, playerAlice)), [
        'm:new', 't:t-rated'
    ]);
    assert.deepEqual(labels(filterHistoryItems(items, { playerId: 'b' }, playerBob)), [
        'm:new', 'm:old', 't:t-unrated'
    ]);
    assert.deepEqual(labels(filterHistoryItems(items, {
        onlyTournaments: true,
        onlyRated: true,
        playerId: 'a'
    }, playerAlice)), ['t:t-rated']);
});

test('Historie: Löschen nimmt Elo- und S/U/N-Änderungen zurück', () => {
    const players = [
        { id: 'a', name: 'Alice', elo: 316, wins: 1, draws: 0, losses: 0 },
        { id: 'b', name: 'Bob', elo: 284, wins: 0, draws: 0, losses: 1 }
    ];
    revertMatchEntry({
        p1Id: 'a', p2Id: 'b', p1Name: 'Alice', p2Name: 'Bob',
        scoreP1: 1, rated: true, diff1: 16, diff2: -16
    }, players);
    assert.equal(players[0].elo, 300);
    assert.equal(players[0].wins, 0);
    assert.equal(players[1].elo, 300);
    assert.equal(players[1].losses, 0);
});

test('Historie: Löschen eines ungewerteten Remis lässt Elo unverändert', () => {
    const players = [
        { id: 'a', name: 'Alice', elo: 300, wins: 0, draws: 2, losses: 0 },
        { id: 'b', name: 'Bob', elo: 300, wins: 0, draws: 1, losses: 0 }
    ];
    revertMatchEntry({
        p1Id: 'a', p2Id: 'b', p1Name: 'Alice', p2Name: 'Bob',
        scoreP1: 0.5, rated: false, diff1: 0, diff2: 0
    }, players);
    assert.equal(players[0].draws, 1);
    assert.equal(players[1].draws, 0);
    assert.equal(players[0].elo, 300);
    assert.equal(players[1].elo, 300);
});
