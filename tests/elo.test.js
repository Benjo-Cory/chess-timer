import test from 'node:test';
import assert from 'node:assert/strict';
import {
    calculateNewElo,
    getMatchSide,
    getPlayerRatedMatches,
    getEloSeriesFromHistory
} from '../js/logic/elo.js';

test('Elo: gleiche Wertung ergibt +16 / -16 / 0', () => {
    assert.equal(calculateNewElo(300, 300, 1), 316);
    assert.equal(calculateNewElo(300, 300, 0), 284);
    assert.equal(calculateNewElo(300, 300, 0.5), 300);
});

test('Elo: Außenseitersieg bringt mehr Punkte und Untergrenze 100 greift', () => {
    assert.equal(calculateNewElo(300, 500, 1), 324);
    assert.ok(calculateNewElo(300, 500, 1) - 300 > 16);
    assert.equal(calculateNewElo(100, 300, 0), 100);
    assert.equal(calculateNewElo(100, 100, 0), 100);
});

test('Elo: getMatchSide erkennt IDs und fällt bei alten Einträgen auf Namen zurück', () => {
    const player = { id: 'p1', name: 'Alice' };
    assert.equal(getMatchSide({ p1Id: 'p1', p2Id: 'p2' }, player), 1);
    assert.equal(getMatchSide({ p1Id: 'p2', p2Id: 'p1' }, player), 2);
    assert.equal(getMatchSide({ p1Id: 'p2', p2Id: 'p3' }, player), null);
    assert.equal(getMatchSide({ p1Name: 'Alice', p2Name: 'Bob' }, player), 1);
    assert.equal(getMatchSide({ p1Name: 'Bob', p2Name: 'Alice' }, player), 2);
});

function makeRatedEntry(index, diff1) {
    const date = new Date(Date.UTC(2026, 0, 1) + index * 86400000).toISOString();
    return {
        id: `m${index}`,
        date,
        p1Id: 'p1',
        p2Id: 'p2',
        p1Name: 'Alice',
        p2Name: 'Bob',
        scoreP1: diff1 > 0 ? 1 : 0,
        rated: true,
        diff1,
        diff2: -diff1,
        elo1After: 0,
        elo2After: 0
    };
}

test('Elo-Verlauf: mehr als 20 Partien werden korrekt chronologisch rekonstruiert', () => {
    const history = [];
    for (let i = 24; i >= 0; i--) history.push(makeRatedEntry(i, 5));
    const player = { id: 'p1', name: 'Alice', elo: 425 };
    const series = getEloSeriesFromHistory(history, player, { limit: 20 });
    assert.equal(series.length, 20);
    assert.equal(series[0], 330);
    assert.equal(series[series.length - 1], 425);
    assert.deepEqual(series, [...series].sort((a, b) => a - b));
});

test('Elo-Verlauf: Zeitraumfilter schränkt auf letzte Tage ein', () => {
    const now = Date.now();
    const day = 86400000;
    const history = [
        { p1Id: 'p1', p2Id: 'p2', date: new Date(now - 1 * day).toISOString(), rated: true, diff1: 4, diff2: -4 },
        { p1Id: 'p1', p2Id: 'p2', date: new Date(now - 50 * day).toISOString(), rated: true, diff1: 6, diff2: -6 },
        { p1Id: 'p1', p2Id: 'p2', date: new Date(now - 100 * day).toISOString(), rated: true, diff1: 10, diff2: -10 }
    ];
    const player = { id: 'p1', name: 'Alice', elo: 320 };
    assert.deepEqual(getEloSeriesFromHistory(history, player, { limit: null, since: now - 30 * day }), [320]);
    assert.deepEqual(getEloSeriesFromHistory(history, player, { limit: null, since: now - 95 * day }), [316, 320]);
    assert.equal(getEloSeriesFromHistory(history, player, { limit: 2 }).length, 2);
});

test('Elo-Verlauf: ungewertete Partien werden ignoriert', () => {
    const player = { id: 'p1', name: 'Alice', elo: 300 };
    const history = [
        { p1Id: 'p1', p2Id: 'p2', date: new Date().toISOString(), rated: false, diff1: 0, diff2: 0 },
        { p1Id: 'p1', p2Id: 'p2', date: new Date().toISOString(), rated: true, diff1: 8, diff2: -8 }
    ];
    const matches = getPlayerRatedMatches(history, player);
    assert.equal(matches.length, 1);
    assert.deepEqual(getEloSeriesFromHistory(history, player), [300]);
});
