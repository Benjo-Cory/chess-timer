import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeMoveLog, formatMoveDurationParts } from '../js/logic/review.js';

test('Zug-Analyse: leeres Protokoll liefert keine Werte', () => {
    const review = analyzeMoveLog([]);
    assert.equal(review.totalMoves, 0);
    assert.equal(review.fastest, null);
    assert.equal(review.longest, null);
    assert.equal(review.players[1].averageSeconds, null);
    assert.equal(review.players[2].averageSeconds, null);
});

test('Zug-Analyse: schnellster Schnitt und längste Überlegung', () => {
    const log = [
        { player: 2, moveNumber: 1, seconds: 10 },
        { player: 1, moveNumber: 1, seconds: 40 },
        { player: 2, moveNumber: 2, seconds: 102 },
        { player: 1, moveNumber: 2, seconds: 20 }
    ];
    const review = analyzeMoveLog(log);
    assert.equal(review.totalMoves, 4);
    assert.deepEqual(review.players[1], { count: 2, totalSeconds: 60, averageSeconds: 30 });
    assert.deepEqual(review.players[2], { count: 2, totalSeconds: 112, averageSeconds: 56 });
    assert.deepEqual(review.fastest, { slots: [1], averageSeconds: 30 });
    assert.deepEqual(review.longest, { slot: 2, moveNumber: 2, globalMoveNumber: 3, seconds: 102 });
});

test('Zug-Analyse: Gleichstand beim schnellsten Schnitt nennt beide Spieler', () => {
    const log = [
        { player: 2, moveNumber: 1, seconds: 12 },
        { player: 1, moveNumber: 1, seconds: 12.004 }
    ];
    const review = analyzeMoveLog(log);
    assert.deepEqual(review.fastest.slots, [1, 2]);
    assert.equal(review.fastest.averageSeconds, 12);
});

test('Zug-Analyse: nur ein Spieler mit Zügen und ungültige Einträge werden ignoriert', () => {
    const log = [
        { player: 2, moveNumber: 1, seconds: 8 },
        null,
        { player: 3, moveNumber: 1, seconds: 5 },
        { player: 1, moveNumber: 1, seconds: -2 },
        { player: 2, moveNumber: 2, seconds: Number.NaN }
    ];
    const review = analyzeMoveLog(log);
    assert.equal(review.totalMoves, 1);
    assert.deepEqual(review.fastest.slots, [2]);
    assert.deepEqual(review.longest, { slot: 2, moveNumber: 1, globalMoveNumber: 1, seconds: 8 });
    assert.equal(review.players[1].count, 0);
});

test('Dauer zerlegen: 102 Sekunden sind 1 Min 42 Sek, Rundung auf volle Sekunden', () => {
    assert.deepEqual(formatMoveDurationParts(102), { totalSeconds: 102, minutes: 1, seconds: 42 });
    assert.deepEqual(formatMoveDurationParts(59.6), { totalSeconds: 60, minutes: 1, seconds: 0 });
    assert.deepEqual(formatMoveDurationParts(0), { totalSeconds: 0, minutes: 0, seconds: 0 });
    assert.deepEqual(formatMoveDurationParts(-5), { totalSeconds: 0, minutes: 0, seconds: 0 });
});
