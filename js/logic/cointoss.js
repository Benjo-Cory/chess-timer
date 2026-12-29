// Partie-Zufalls-Ausloser („Wer spielt Weiß?“) – reine Logik, ohne DOM

// Liefert den Slot (1 oder 2), der Weiß bekommt.
export function pickWhiteSlot(rng = Math.random) {
    return rng() < 0.5 ? 1 : 2;
}

// Farbzuordnung für den Auslosungs-Slot (null bei ungültigem Slot).
export function colorsForWhiteSlot(slot) {
    if (slot !== 1 && slot !== 2) return null;
    return slot === 1
        ? { player1Color: 'white', player2Color: 'black' }
        : { player1Color: 'black', player2Color: 'white' };
}
