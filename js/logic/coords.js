// Brett-Koordinaten-Trainer: Spielfeld-Namen und Zufallsauswahl (reine Logik)

export const BOARD_FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
export const BOARD_RANKS = [8, 7, 6, 5, 4, 3, 2, 1];

// Alle 64 Felder in Brett-Reihenfolge (Reihe 8 oben, Datei a links)
export function getAllSquares() {
    const squares = [];
    BOARD_RANKS.forEach(rank => {
        BOARD_FILES.forEach(file => {
            squares.push(`${file}${rank}`);
        });
    });
    return squares;
}

export function pickRandomSquare(exclude = null, rng = Math.random) {
    const squares = getAllSquares();
    const pool = exclude ? squares.filter(square => square !== exclude) : squares;
    const rawIndex = Math.floor(rng() * pool.length);
    const index = Math.max(0, Math.min(pool.length - 1, rawIndex));
    return pool[index];
}

export function isLightSquare(square) {
    const file = BOARD_FILES.indexOf(square[0]);
    const rank = parseInt(square.slice(1), 10);
    if (file < 0 || Number.isNaN(rank)) return false;
    return (file + rank) % 2 === 0;
}
