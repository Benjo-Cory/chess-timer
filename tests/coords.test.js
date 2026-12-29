import test from 'node:test';
import assert from 'node:assert/strict';
import {
    getAllSquares,
    pickRandomSquare,
    isLightSquare
} from '../js/logic/coords.js';

test('Koordinaten: alle 64 Felder eindeutig in Brett-Reihenfolge', () => {
    const squares = getAllSquares();
    assert.equal(squares.length, 64);
    assert.equal(new Set(squares).size, 64);
    assert.equal(squares[0], 'a8');
    assert.equal(squares[7], 'h8');
    assert.equal(squares[56], 'a1');
    assert.equal(squares[63], 'h1');
});

test('Koordinaten: Zufallsauswahl schließt das vorherige Feld aus', () => {
    const rng = () => 0;
    const first = pickRandomSquare(null, rng);
    assert.equal(first, 'a8');
    const next = pickRandomSquare('a8', rng);
    assert.equal(next, 'b8');
    assert.notEqual(next, 'a8');
});

test('Koordinaten: rng nahe 1 bleibt im gültigen Bereich', () => {
    const square = pickRandomSquare(null, () => 0.999999);
    assert.equal(square, 'h1');
    assert.ok(getAllSquares().includes(square));
});

test('Koordinaten: Feldnamen sind gültig und Farben wechseln sich ab', () => {
    const all = getAllSquares();
    assert.ok(all.every(s => /^[a-h][1-8]$/.test(s)));
    // a1 ist dunkel, h1 ist hell, a8 ist hell, h8 ist dunkel
    assert.equal(isLightSquare('a1'), false);
    assert.equal(isLightSquare('h1'), true);
    assert.equal(isLightSquare('a8'), true);
    assert.equal(isLightSquare('h8'), false);
    assert.equal(isLightSquare('ungueltig'), false);
});
