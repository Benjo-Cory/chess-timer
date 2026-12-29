import test from 'node:test';
import assert from 'node:assert/strict';
import { pickWhiteSlot, colorsForWhiteSlot } from '../js/logic/cointoss.js';

test('Münzwurf: rng unter 0,5 ergibt Spieler 1, sonst Spieler 2', () => {
    assert.equal(pickWhiteSlot(() => 0), 1);
    assert.equal(pickWhiteSlot(() => 0.499), 1);
    assert.equal(pickWhiteSlot(() => 0.5), 2);
    assert.equal(pickWhiteSlot(() => 0.999), 2);
});

test('Münzwurf: Farben werden dem Weiß-Slot korrekt zugeordnet', () => {
    assert.deepEqual(colorsForWhiteSlot(1), { player1Color: 'white', player2Color: 'black' });
    assert.deepEqual(colorsForWhiteSlot(2), { player1Color: 'black', player2Color: 'white' });
    assert.equal(colorsForWhiteSlot(null), null);
    assert.equal(colorsForWhiteSlot(3), null);
});
