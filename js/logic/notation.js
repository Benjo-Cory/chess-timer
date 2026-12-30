// Notations-Trainer: Brett, legale Züge, SAN-Notation und Aufgaben (reine Logik)

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const OTHER = { w: 'b', b: 'w' };

const KNIGHT_OFFSETS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING_OFFSETS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIAGONAL_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTHOGONAL_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const PROMOTION_PIECES = ['q', 'r', 'b', 'n'];

export const PIECE_LETTERS = {
    de: { k: 'K', q: 'D', r: 'T', b: 'L', n: 'S', p: '' },
    en: { k: 'K', q: 'Q', r: 'R', b: 'B', n: 'N', p: '' }
};

export const PIECE_SYMBOLS = {
    k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟'
};

export const PIECE_NAMES = {
    de: {
        w: { k: 'weißer König', q: 'weiße Dame', r: 'weißer Turm', b: 'weißer Läufer', n: 'weißer Springer', p: 'weißer Bauer' },
        b: { k: 'schwarzer König', q: 'schwarze Dame', r: 'schwarzer Turm', b: 'schwarzer Läufer', n: 'schwarzer Springer', p: 'schwarzer Bauer' }
    },
    en: {
        w: { k: 'white king', q: 'white queen', r: 'white rook', b: 'white bishop', n: 'white knight', p: 'white pawn' },
        b: { k: 'black king', q: 'black queen', r: 'black rook', b: 'black bishop', n: 'black knight', p: 'black pawn' }
    }
};

export const DIFFICULTIES = ['easy', 'medium', 'hard'];

export function getPieceName(piece, lang = 'de') {
    if (!piece) return '';
    const names = PIECE_NAMES[lang] || PIECE_NAMES.de;
    return names[piece.color]?.[piece.type] || '';
}

export function squareName(file, rank) {
    if (file < 0 || file > 7 || rank < 1 || rank > 8) return null;
    return FILES[file] + rank;
}

function squareParts(square) {
    return { file: square.charCodeAt(0) - 97, rank: Number(square[1]) };
}

function pieceAt(board, file, rank) {
    if (file < 0 || file > 7 || rank < 1 || rank > 8) return null;
    return board.pieces[FILES[file] + rank] || null;
}

export function emptyBoard() {
    return {
        pieces: {},
        castling: { wK: false, wQ: false, bK: false, bQ: false }
    };
}

export function initialBoard() {
    const board = emptyBoard();
    board.castling = { wK: true, wQ: true, bK: true, bQ: true };
    const backRank = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
    for (let f = 0; f < 8; f++) {
        board.pieces[FILES[f] + '1'] = { type: backRank[f], color: 'w' };
        board.pieces[FILES[f] + '2'] = { type: 'p', color: 'w' };
        board.pieces[FILES[f] + '8'] = { type: backRank[f], color: 'b' };
        board.pieces[FILES[f] + '7'] = { type: 'p', color: 'b' };
    }
    return board;
}

function cloneBoard(board) {
    const pieces = {};
    for (const [square, piece] of Object.entries(board.pieces)) {
        pieces[square] = { ...piece };
    }
    return { pieces, castling: { ...board.castling } };
}

export function isSquareAttacked(board, square, byColor) {
    const { file, rank } = squareParts(square);

    const pawnRank = byColor === 'w' ? rank - 1 : rank + 1;
    for (const df of [-1, 1]) {
        const p = pieceAt(board, file + df, pawnRank);
        if (p && p.color === byColor && p.type === 'p') return true;
    }

    for (const [df, dr] of KNIGHT_OFFSETS) {
        const p = pieceAt(board, file + df, rank + dr);
        if (p && p.color === byColor && p.type === 'n') return true;
    }

    for (const [df, dr] of KING_OFFSETS) {
        const p = pieceAt(board, file + df, rank + dr);
        if (p && p.color === byColor && p.type === 'k') return true;
    }

    for (const [df, dr] of DIAGONAL_DIRS) {
        let f = file + df;
        let r = rank + dr;
        while (f >= 0 && f <= 7 && r >= 1 && r <= 8) {
            const p = pieceAt(board, f, r);
            if (p) {
                if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
                break;
            }
            f += df;
            r += dr;
        }
    }

    for (const [df, dr] of ORTHOGONAL_DIRS) {
        let f = file + df;
        let r = rank + dr;
        while (f >= 0 && f <= 7 && r >= 1 && r <= 8) {
            const p = pieceAt(board, f, r);
            if (p) {
                if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
                break;
            }
            f += df;
            r += dr;
        }
    }

    return false;
}

function findKing(board, color) {
    for (const [square, piece] of Object.entries(board.pieces)) {
        if (piece.type === 'k' && piece.color === color) return square;
    }
    return null;
}

export function inCheck(board, color) {
    const king = findKing(board, color);
    if (!king) return false;
    return isSquareAttacked(board, king, OTHER[color]);
}

function addPawnMove(moves, from, to, capture, color, promotion) {
    if (promotion) {
        PROMOTION_PIECES.forEach(promo => {
            moves.push({ from, to, piece: 'p', color, capture, promotion: promo });
        });
    } else {
        moves.push({ from, to, piece: 'p', color, capture });
    }
}

function addCastlingMoves(moves, board, color) {
    const homeRank = color === 'w' ? 1 : 8;
    const kingSquare = 'e' + homeRank;
    const king = board.pieces[kingSquare];
    if (!king || king.type !== 'k' || king.color !== color) return;
    if (inCheck(board, color)) return;
    const opponent = OTHER[color];

    const shortRight = color === 'w' ? board.castling.wK : board.castling.bK;
    const shortRook = board.pieces['h' + homeRank];
    if (
        shortRight && shortRook && shortRook.type === 'r' && shortRook.color === color &&
        !board.pieces['f' + homeRank] && !board.pieces['g' + homeRank] &&
        !isSquareAttacked(board, 'f' + homeRank, opponent) &&
        !isSquareAttacked(board, 'g' + homeRank, opponent)
    ) {
        moves.push({ from: kingSquare, to: 'g' + homeRank, piece: 'k', color, capture: false, castle: 'k' });
    }

    const longRight = color === 'w' ? board.castling.wQ : board.castling.bQ;
    const longRook = board.pieces['a' + homeRank];
    if (
        longRight && longRook && longRook.type === 'r' && longRook.color === color &&
        !board.pieces['b' + homeRank] && !board.pieces['c' + homeRank] && !board.pieces['d' + homeRank] &&
        !isSquareAttacked(board, 'd' + homeRank, opponent) &&
        !isSquareAttacked(board, 'c' + homeRank, opponent)
    ) {
        moves.push({ from: kingSquare, to: 'c' + homeRank, piece: 'k', color, capture: false, castle: 'q' });
    }
}

function pseudoMoves(board, color) {
    const moves = [];
    const opponent = OTHER[color];

    for (const [from, piece] of Object.entries(board.pieces)) {
        if (piece.color !== color) continue;
        const { file, rank } = squareParts(from);

        if (piece.type === 'p') {
            const dir = color === 'w' ? 1 : -1;
            const startRank = color === 'w' ? 2 : 7;
            const promoRank = color === 'w' ? 8 : 1;
            const oneRank = rank + dir;
            if (oneRank >= 1 && oneRank <= 8) {
                const one = FILES[file] + oneRank;
                if (!board.pieces[one]) {
                    addPawnMove(moves, from, one, false, color, oneRank === promoRank);
                    const two = FILES[file] + (rank + 2 * dir);
                    if (rank === startRank && !board.pieces[two]) {
                        moves.push({ from, to: two, piece: 'p', color, capture: false });
                    }
                }
                for (const df of [-1, 1]) {
                    const tf = file + df;
                    if (tf < 0 || tf > 7) continue;
                    const to = FILES[tf] + oneRank;
                    const target = board.pieces[to];
                    if (target && target.color === opponent) {
                        addPawnMove(moves, from, to, true, color, oneRank === promoRank);
                    }
                }
            }
            continue;
        }

        if (piece.type === 'n') {
            for (const [df, dr] of KNIGHT_OFFSETS) {
                const to = squareName(file + df, rank + dr);
                if (!to) continue;
                const target = board.pieces[to];
                if (target && target.color === color) continue;
                moves.push({ from, to, piece: 'n', color, capture: !!target });
            }
            continue;
        }

        if (piece.type === 'k') {
            for (const [df, dr] of KING_OFFSETS) {
                const to = squareName(file + df, rank + dr);
                if (!to) continue;
                const target = board.pieces[to];
                if (target && target.color === color) continue;
                moves.push({ from, to, piece: 'k', color, capture: !!target });
            }
            continue;
        }

        if (piece.type === 'b' || piece.type === 'r' || piece.type === 'q') {
            const dirs = piece.type === 'b'
                ? DIAGONAL_DIRS
                : piece.type === 'r'
                    ? ORTHOGONAL_DIRS
                    : [...DIAGONAL_DIRS, ...ORTHOGONAL_DIRS];
            for (const [df, dr] of dirs) {
                let f = file + df;
                let r = rank + dr;
                while (f >= 0 && f <= 7 && r >= 1 && r <= 8) {
                    const to = FILES[f] + r;
                    const target = board.pieces[to];
                    if (target) {
                        if (target.color === opponent) {
                            moves.push({ from, to, piece: piece.type, color, capture: true });
                        }
                        break;
                    }
                    moves.push({ from, to, piece: piece.type, color, capture: false });
                    f += df;
                    r += dr;
                }
            }
        }
    }

    addCastlingMoves(moves, board, color);
    return moves;
}

export function applyMove(board, move) {
    const next = cloneBoard(board);
    const piece = next.pieces[move.from];
    if (!piece) return next;

    delete next.pieces[move.from];

    if (move.castle) {
        const homeRank = piece.color === 'w' ? '1' : '8';
        if (move.castle === 'k') {
            const rook = next.pieces['h' + homeRank];
            delete next.pieces['h' + homeRank];
            next.pieces['f' + homeRank] = rook;
        } else {
            const rook = next.pieces['a' + homeRank];
            delete next.pieces['a' + homeRank];
            next.pieces['d' + homeRank] = rook;
        }
    }

    next.pieces[move.to] = move.promotion
        ? { type: move.promotion, color: piece.color }
        : piece;

    if (piece.type === 'k') {
        if (piece.color === 'w') {
            next.castling.wK = false;
            next.castling.wQ = false;
        } else {
            next.castling.bK = false;
            next.castling.bQ = false;
        }
    }
    if (move.from === 'h1' || move.to === 'h1') next.castling.wK = false;
    if (move.from === 'a1' || move.to === 'a1') next.castling.wQ = false;
    if (move.from === 'h8' || move.to === 'h8') next.castling.bK = false;
    if (move.from === 'a8' || move.to === 'a8') next.castling.bQ = false;

    return next;
}

export function legalMoves(board, color) {
    const result = [];
    for (const move of pseudoMoves(board, color)) {
        const next = applyMove(board, move);
        if (!inCheck(next, color)) result.push(move);
    }
    return result;
}

// ===== Kurznotation (SAN) =====

export function moveToSan(board, move, lang = 'de') {
    const letters = PIECE_LETTERS[lang] || PIECE_LETTERS.de;
    const next = applyMove(board, move);
    const opponent = OTHER[move.color];

    let suffix = '';
    if (inCheck(next, opponent)) {
        suffix = legalMoves(next, opponent).length === 0 ? '#' : '+';
    }

    if (move.castle) {
        return (move.castle === 'k' ? 'O-O' : 'O-O-O') + suffix;
    }

    if (move.piece === 'p') {
        const base = move.capture ? `${move.from[0]}x${move.to}` : move.to;
        const promo = move.promotion ? `=${letters[move.promotion]}` : '';
        return base + promo + suffix;
    }

    let disambig = '';
    if (move.piece !== 'k') {
        const others = legalMoves(board, move.color).filter(m =>
            m.piece === move.piece &&
            m.to === move.to &&
            m.from !== move.from &&
            !m.promotion
        );
        const otherSquares = [...new Set(others.map(m => m.from))];
        if (otherSquares.length > 0) {
            const sameFile = otherSquares.some(sq => sq[0] === move.from[0]);
            const sameRank = otherSquares.some(sq => sq[1] === move.from[1]);
            if (!sameFile) disambig = move.from[0];
            else if (!sameRank) disambig = move.from[1];
            else disambig = move.from;
        }
    }

    return `${letters[move.piece]}${disambig}${move.capture ? 'x' : ''}${move.to}${suffix}`;
}

// ===== Aufgaben-Generierung =====

const ALL_SQUARES = [];
for (let rank = 8; rank >= 1; rank--) {
    for (let file = 0; file < 8; file++) {
        ALL_SQUARES.push(FILES[file] + rank);
    }
}

const PIECE_POOL = ['n', 'b', 'r', 'q', 'p'];
const NON_PAWN_POOL = ['n', 'b', 'r', 'q'];

function randIndex(rng, length) {
    const raw = Math.floor(rng() * length);
    return Math.max(0, Math.min(length - 1, raw));
}

function pick(rng, list) {
    return list[randIndex(rng, list.length)];
}

function pickOrNull(rng, list) {
    return list.length ? pick(rng, list) : null;
}

function distanceBetween(a, b) {
    const fa = a.charCodeAt(0) - 97;
    const fb = b.charCodeAt(0) - 97;
    const ra = Number(a[1]);
    const rb = Number(b[1]);
    return Math.max(Math.abs(fa - fb), Math.abs(ra - rb));
}

function emptySquares(board) {
    return ALL_SQUARES.filter(sq => !board.pieces[sq]);
}

function isQuiet(board) {
    if (!findKing(board, 'w') || !findKing(board, 'b')) return false;
    return !inCheck(board, 'w') && !inCheck(board, 'b');
}

function pawnPlaceable(color, square) {
    const rank = Number(square[1]);
    return color === 'w' ? rank >= 2 && rank <= 6 : rank >= 3 && rank <= 7;
}

function pieceAttacks(type, color, from, target) {
    if (from === target) return false;
    const board = emptyBoard();
    board.pieces[from] = { type, color };
    return isSquareAttacked(board, target, color);
}

function placeKings(board, rng, avoid = []) {
    const blocked = new Set(avoid);
    const free = emptySquares(board).filter(sq => !blocked.has(sq));
    for (let i = 0; i < 100; i++) {
        const wk = pick(rng, free);
        const bk = pick(rng, free);
        if (wk === bk || distanceBetween(wk, bk) <= 1) continue;
        board.pieces[wk] = { type: 'k', color: 'w' };
        board.pieces[bk] = { type: 'k', color: 'b' };
        if (!inCheck(board, 'w') && !inCheck(board, 'b')) return true;
        delete board.pieces[wk];
        delete board.pieces[bk];
    }
    return false;
}

function addQuietPiece(board, rng, color, types, avoid = []) {
    if (!types.length) return false;
    const blocked = new Set(avoid);
    const type = pick(rng, types);
    const options = emptySquares(board).filter(sq =>
        !blocked.has(sq) && (type !== 'p' || pawnPlaceable(color, sq))
    );
    if (!options.length) return false;
    const square = pick(rng, options);
    board.pieces[square] = { type, color };
    if (!isQuiet(board)) {
        delete board.pieces[square];
        return false;
    }
    return true;
}

function buildEasyTask(rng) {
    for (let attempt = 0; attempt < 400; attempt++) {
        const board = emptyBoard();
        const color = rng() < 0.5 ? 'w' : 'b';
        if (!placeKings(board, rng)) continue;

        const type = pick(rng, PIECE_POOL);
        const from = pickOrNull(rng, emptySquares(board).filter(sq =>
            type !== 'p' || pawnPlaceable(color, sq)
        ));
        if (!from) continue;
        board.pieces[from] = { type, color };
        if (!isQuiet(board)) continue;

        const moves = legalMoves(board, color).filter(m =>
            m.from === from &&
            !m.capture &&
            !m.castle &&
            !m.promotion &&
            !inCheck(applyMove(board, m), OTHER[color])
        );
        if (!moves.length) continue;
        const move = pick(rng, moves);
        return { board, move, color, difficulty: 'easy', subtype: 'quiet' };
    }
    return null;
}

function easyFallback(rng) {
    const board = emptyBoard();
    board.pieces.a1 = { type: 'k', color: 'w' };
    board.pieces.h8 = { type: 'k', color: 'b' };
    board.pieces.b1 = { type: 'n', color: 'w' };
    const moves = legalMoves(board, 'w').filter(m =>
        m.from === 'b1' && !m.capture &&
        !inCheck(applyMove(board, m), 'b')
    );
    return { board, move: pick(rng, moves), color: 'w', difficulty: 'easy', subtype: 'quiet' };
}

function buildMediumTask(rng) {
    for (let attempt = 0; attempt < 400; attempt++) {
        const board = emptyBoard();
        const color = rng() < 0.5 ? 'w' : 'b';
        const opponent = OTHER[color];
        if (!placeKings(board, rng)) continue;

        const type = pick(rng, PIECE_POOL);
        const from = pickOrNull(rng, emptySquares(board).filter(sq =>
            type !== 'p' || pawnPlaceable(color, sq)
        ));
        if (!from) continue;
        const targets = emptySquares(board).filter(sq =>
            sq !== from && pieceAttacks(type, color, from, sq)
        );
        const to = pickOrNull(rng, targets);
        if (!to) continue;

        board.pieces[from] = { type, color };
        const capturedOptions = (to[1] === '1' || to[1] === '8')
            ? NON_PAWN_POOL
            : PIECE_POOL;
        board.pieces[to] = { type: pick(rng, capturedOptions), color: opponent };
        if (!isQuiet(board)) continue;

        addQuietPiece(board, rng, color, PIECE_POOL.filter(t => t !== type), [from, to]);
        addQuietPiece(board, rng, opponent, PIECE_POOL, [from, to]);

        const move = legalMoves(board, color).find(m =>
            m.from === from &&
            m.to === to &&
            m.piece === type &&
            m.capture &&
            !m.promotion &&
            !m.castle
        );
        if (!move) continue;
        return { board, move, color, difficulty: 'medium', subtype: 'capture' };
    }
    return null;
}

function mediumFallback() {
    const board = emptyBoard();
    board.pieces.a1 = { type: 'k', color: 'w' };
    board.pieces.h8 = { type: 'k', color: 'b' };
    board.pieces.c3 = { type: 'n', color: 'w' };
    board.pieces.d5 = { type: 'n', color: 'b' };
    const move = legalMoves(board, 'w').find(m =>
        m.from === 'c3' && m.to === 'd5' && m.capture
    );
    return { board, move, color: 'w', difficulty: 'medium', subtype: 'capture' };
}

function buildCastlingTask(rng) {
    for (let attempt = 0; attempt < 150; attempt++) {
        const board = emptyBoard();
        const color = rng() < 0.5 ? 'w' : 'b';
        const opponent = OTHER[color];
        const homeRank = color === 'w' ? 1 : 8;
        const side = rng() < 0.5 ? 'k' : 'q';
        const kingSq = `e${homeRank}`;
        const rookSq = `${side === 'k' ? 'h' : 'a'}${homeRank}`;

        board.pieces[kingSq] = { type: 'k', color };
        board.pieces[rookSq] = { type: 'r', color };
        board.castling = { wK: false, wQ: false, bK: false, bQ: false };
        const rightsKey = `${color === 'w' ? 'w' : 'b'}${side === 'k' ? 'K' : 'Q'}`;
        board.castling[rightsKey] = true;

        const free = emptySquares(board).filter(sq => distanceBetween(sq, kingSq) > 1);
        const oppKingSq = pickOrNull(rng, free);
        if (!oppKingSq) continue;
        board.pieces[oppKingSq] = { type: 'k', color: opponent };
        if (!isQuiet(board)) continue;

        const move = legalMoves(board, color).find(m => m.castle === side);
        if (!move) continue;
        return { board, move, color, difficulty: 'hard', subtype: 'castle' };
    }
    return null;
}

function castlingFallback() {
    const board = emptyBoard();
    board.pieces.e1 = { type: 'k', color: 'w' };
    board.pieces.h1 = { type: 'r', color: 'w' };
    board.pieces.a8 = { type: 'k', color: 'b' };
    board.castling = { wK: true, wQ: false, bK: false, bQ: false };
    const move = legalMoves(board, 'w').find(m => m.castle === 'k');
    return { board, move, color: 'w', difficulty: 'hard', subtype: 'castle' };
}

function buildDisambiguationTask(rng) {
    const types = ['n', 'r', 'b', 'q'];
    for (let attempt = 0; attempt < 250; attempt++) {
        const color = rng() < 0.5 ? 'w' : 'b';
        const type = pick(rng, types);
        const target = pick(rng, ALL_SQUARES);
        const origins = ALL_SQUARES.filter(sq =>
            sq !== target && pieceAttacks(type, color, sq, target)
        );
        if (origins.length < 2) continue;
        const from1 = pick(rng, origins);
        const from2 = pick(rng, origins.filter(sq => sq !== from1));

        const board = emptyBoard();
        if (!placeKings(board, rng, [target, from1, from2])) continue;
        board.pieces[from1] = { type, color };
        board.pieces[from2] = { type, color };
        if (!isQuiet(board)) continue;

        const candidates = legalMoves(board, color).filter(m =>
            m.to === target &&
            (m.from === from1 || m.from === from2) &&
            m.piece === type &&
            !m.promotion
        );
        const legalOrigins = new Set(candidates.map(m => m.from));
        if (!legalOrigins.has(from1) || !legalOrigins.has(from2)) continue;

        const move = pick(rng, candidates);
        return { board, move, color, difficulty: 'hard', subtype: 'disambiguation' };
    }
    return null;
}

function disambiguationFallback() {
    const board = emptyBoard();
    board.pieces.a1 = { type: 'k', color: 'w' };
    board.pieces.e8 = { type: 'k', color: 'b' };
    board.pieces.a3 = { type: 'r', color: 'w' };
    board.pieces.h3 = { type: 'r', color: 'w' };
    const candidates = legalMoves(board, 'w').filter(m =>
        m.to === 'c3' && m.piece === 'r' &&
        (m.from === 'a3' || m.from === 'h3')
    );
    return {
        board,
        move: candidates[0],
        color: 'w',
        difficulty: 'hard',
        subtype: 'disambiguation'
    };
}

function buildCheckTask(rng) {
    for (let attempt = 0; attempt < 400; attempt++) {
        const color = rng() < 0.5 ? 'w' : 'b';
        const opponent = OTHER[color];
        const type = pick(rng, PIECE_POOL);
        const kingSq = pick(rng, ALL_SQUARES);

        let checkSquares = ALL_SQUARES.filter(sq =>
            sq !== kingSq && pieceAttacks(type, color, sq, kingSq)
        );
        if (type === 'p') {
            const promoRank = color === 'w' ? '8' : '1';
            checkSquares = checkSquares.filter(sq => sq[1] !== promoRank);
        }
        const to = pickOrNull(rng, checkSquares);
        if (!to) continue;

        let origins;
        if (type === 'p') {
            const dir = color === 'w' ? 1 : -1;
            const fromRank = Number(to[1]) - dir;
            origins = fromRank >= 1 && fromRank <= 8
                ? [`${to[0]}${fromRank}`]
                : [];
            origins = origins.filter(sq => {
                const rank = Number(sq[1]);
                return color === 'w' ? rank >= 2 && rank <= 7 : rank >= 2 && rank <= 7;
            });
        } else {
            origins = ALL_SQUARES.filter(sq =>
                sq !== to &&
                sq !== kingSq &&
                pieceAttacks(type, color, sq, to) &&
                !pieceAttacks(type, color, sq, kingSq)
            );
        }
        const from = pickOrNull(rng, origins);
        if (!from || from === to) continue;

        const board = emptyBoard();
        board.pieces[kingSq] = { type: 'k', color: opponent };
        const ownKingOptions = ALL_SQUARES.filter(sq =>
            !board.pieces[sq] &&
            sq !== from &&
            sq !== to &&
            distanceBetween(sq, kingSq) > 1
        );
        const ownKingSq = pickOrNull(rng, ownKingOptions);
        if (!ownKingSq) continue;
        board.pieces[ownKingSq] = { type: 'k', color };
        board.pieces[from] = { type, color };
        if (!isQuiet(board)) continue;

        addQuietPiece(board, rng, color, PIECE_POOL.filter(t => t !== type), [from, to]);
        addQuietPiece(board, rng, opponent, PIECE_POOL, [from, to, kingSq, ownKingSq]);

        const candidates = legalMoves(board, color).filter(m =>
            m.from === from &&
            m.to === to &&
            m.piece === type &&
            !m.promotion &&
            !m.capture &&
            !m.castle
        );
        const move = candidates.find(m => inCheck(applyMove(board, m), opponent));
        if (!move) continue;
        return { board, move, color, difficulty: 'hard', subtype: 'check' };
    }
    return null;
}

function checkFallback() {
    const board = emptyBoard();
    board.pieces.a1 = { type: 'k', color: 'w' };
    board.pieces.h8 = { type: 'k', color: 'b' };
    board.pieces.b1 = { type: 'r', color: 'w' };
    const move = legalMoves(board, 'w').find(m =>
        m.from === 'b1' && m.to === 'b8' && inCheck(applyMove(board, m), 'b')
    );
    return { board, move, color: 'w', difficulty: 'hard', subtype: 'check' };
}

export function createTask(difficulty = 'easy', rng = Math.random) {
    if (difficulty === 'medium') {
        return buildMediumTask(rng) || mediumFallback();
    }
    if (difficulty === 'hard') {
        for (let i = 0; i < 80; i++) {
            const roll = rng();
            const task = roll < 0.34
                ? buildCastlingTask(rng)
                : roll < 0.67
                    ? buildDisambiguationTask(rng)
                    : buildCheckTask(rng);
            if (task) return task;
        }
        return castlingFallback();
    }
    return buildEasyTask(rng) || easyFallback(rng);
}
