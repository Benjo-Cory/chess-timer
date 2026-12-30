// Lokales Schachspiel: vollständige Zugregeln (Rochade, En Passant, Umwandlung,
// Schach/Matt, Patt, Remis) als reine Logik ohne DOM.

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const OTHER = { w: 'b', b: 'w' };
const PROMOTION_PIECES = ['q', 'r', 'b', 'n'];

const KNIGHT_OFFSETS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING_OFFSETS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIAGONAL_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTHOGONAL_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

export const SAN_LETTERS = {
    de: { k: 'K', q: 'D', r: 'T', b: 'L', n: 'S', p: '' },
    en: { k: 'K', q: 'Q', r: 'R', b: 'B', n: 'N', p: '' }
};

function squareParts(square) {
    return { file: square.charCodeAt(0) - 97, rank: Number(square[1]) };
}

function squareName(file, rank) {
    if (file < 0 || file > 7 || rank < 1 || rank > 8) return null;
    return FILES[file] + rank;
}

function pieceAt(pieces, file, rank) {
    if (file < 0 || file > 7 || rank < 1 || rank > 8) return null;
    return pieces[FILES[file] + rank] || null;
}

function clonePieces(pieces) {
    const copy = {};
    for (const [square, piece] of Object.entries(pieces)) {
        copy[square] = { type: piece.type, color: piece.color };
    }
    return copy;
}

export function cloneState(state) {
    return {
        pieces: clonePieces(state.pieces),
        castling: { ...state.castling },
        ep: state.ep,
        turn: state.turn,
        halfmove: state.halfmove,
        fullmove: state.fullmove
    };
}

export function createInitialState() {
    const pieces = {};
    const backRank = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
    for (let f = 0; f < 8; f++) {
        pieces[FILES[f] + '1'] = { type: backRank[f], color: 'w' };
        pieces[FILES[f] + '2'] = { type: 'p', color: 'w' };
        pieces[FILES[f] + '7'] = { type: 'p', color: 'b' };
        pieces[FILES[f] + '8'] = { type: backRank[f], color: 'b' };
    }
    return {
        pieces,
        castling: { wK: true, wQ: true, bK: true, bQ: true },
        ep: null,
        turn: 'w',
        halfmove: 0,
        fullmove: 1
    };
}

export function findKing(state, color) {
    for (const [square, piece] of Object.entries(state.pieces)) {
        if (piece.type === 'k' && piece.color === color) return square;
    }
    return null;
}

export function isSquareAttacked(state, square, byColor) {
    const { file, rank } = squareParts(square);

    const pawnRank = byColor === 'w' ? rank - 1 : rank + 1;
    for (const df of [-1, 1]) {
        const p = pieceAt(state.pieces, file + df, pawnRank);
        if (p && p.color === byColor && p.type === 'p') return true;
    }

    for (const [df, dr] of KNIGHT_OFFSETS) {
        const p = pieceAt(state.pieces, file + df, rank + dr);
        if (p && p.color === byColor && p.type === 'n') return true;
    }

    for (const [df, dr] of KING_OFFSETS) {
        const p = pieceAt(state.pieces, file + df, rank + dr);
        if (p && p.color === byColor && p.type === 'k') return true;
    }

    for (const [df, dr] of DIAGONAL_DIRS) {
        let f = file + df;
        let r = rank + dr;
        while (f >= 0 && f <= 7 && r >= 1 && r <= 8) {
            const p = pieceAt(state.pieces, f, r);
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
            const p = pieceAt(state.pieces, f, r);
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

export function inCheck(state, color) {
    const king = findKing(state, color);
    if (!king) return false;
    return isSquareAttacked(state, king, OTHER[color]);
}

function addPawnMove(moves, from, to, capture, color, promotion, epCaptured = null) {
    if (promotion) {
        PROMOTION_PIECES.forEach(promo => {
            moves.push({ from, to, piece: 'p', color, capture, promotion: promo });
        });
        return;
    }
    const move = { from, to, piece: 'p', color, capture };
    if (epCaptured) {
        move.ep = true;
        move.epCaptured = epCaptured;
    }
    moves.push(move);
}

function addCastlingMoves(moves, state, color) {
    const homeRank = color === 'w' ? 1 : 8;
    const kingSquare = `e${homeRank}`;
    const king = state.pieces[kingSquare];
    if (!king || king.type !== 'k' || king.color !== color) return;
    if (inCheck(state, color)) return;
    const opponent = OTHER[color];

    const shortRight = color === 'w' ? state.castling.wK : state.castling.bK;
    const shortRook = state.pieces[`h${homeRank}`];
    if (
        shortRight && shortRook && shortRook.type === 'r' && shortRook.color === color &&
        !state.pieces[`f${homeRank}`] && !state.pieces[`g${homeRank}`] &&
        !isSquareAttacked(state, `f${homeRank}`, opponent) &&
        !isSquareAttacked(state, `g${homeRank}`, opponent)
    ) {
        moves.push({
            from: kingSquare,
            to: `g${homeRank}`,
            piece: 'k',
            color,
            capture: false,
            castle: 'k'
        });
    }

    const longRight = color === 'w' ? state.castling.wQ : state.castling.bQ;
    const longRook = state.pieces[`a${homeRank}`];
    if (
        longRight && longRook && longRook.type === 'r' && longRook.color === color &&
        !state.pieces[`b${homeRank}`] && !state.pieces[`c${homeRank}`] && !state.pieces[`d${homeRank}`] &&
        !isSquareAttacked(state, `d${homeRank}`, opponent) &&
        !isSquareAttacked(state, `c${homeRank}`, opponent)
    ) {
        moves.push({
            from: kingSquare,
            to: `c${homeRank}`,
            piece: 'k',
            color,
            capture: false,
            castle: 'q'
        });
    }
}

function pseudoMoves(state, color) {
    const moves = [];
    const opponent = OTHER[color];
    const pieces = state.pieces;

    for (const [from, piece] of Object.entries(pieces)) {
        if (piece.color !== color) continue;
        const { file, rank } = squareParts(from);

        if (piece.type === 'p') {
            const dir = color === 'w' ? 1 : -1;
            const startRank = color === 'w' ? 2 : 7;
            const promoRank = color === 'w' ? 8 : 1;
            const oneRank = rank + dir;
            if (oneRank >= 1 && oneRank <= 8) {
                const one = FILES[file] + oneRank;
                if (!pieces[one]) {
                    addPawnMove(moves, from, one, false, color, oneRank === promoRank);
                    const two = FILES[file] + (rank + 2 * dir);
                    if (rank === startRank && !pieces[two]) {
                        moves.push({ from, to: two, piece: 'p', color, capture: false });
                    }
                }
                for (const df of [-1, 1]) {
                    const tf = file + df;
                    if (tf < 0 || tf > 7) continue;
                    const to = FILES[tf] + oneRank;
                    const target = pieces[to];
                    if (target && target.color === opponent) {
                        addPawnMove(moves, from, to, true, color, oneRank === promoRank);
                    } else if (
                        !target && state.ep === to &&
                        pieces[FILES[tf] + rank] &&
                        pieces[FILES[tf] + rank].type === 'p' &&
                        pieces[FILES[tf] + rank].color === opponent
                    ) {
                        addPawnMove(moves, from, to, true, color, false, FILES[tf] + rank);
                    }
                }
            }
            continue;
        }

        if (piece.type === 'n') {
            for (const [df, dr] of KNIGHT_OFFSETS) {
                const to = squareName(file + df, rank + dr);
                if (!to) continue;
                const target = pieces[to];
                if (target && target.color === color) continue;
                moves.push({ from, to, piece: 'n', color, capture: !!target });
            }
            continue;
        }

        if (piece.type === 'k') {
            for (const [df, dr] of KING_OFFSETS) {
                const to = squareName(file + df, rank + dr);
                if (!to) continue;
                const target = pieces[to];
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
                    const target = pieces[to];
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

    addCastlingMoves(moves, state, color);
    return moves;
}

export function applyMove(state, move) {
    const next = cloneState(state);
    const piece = next.pieces[move.from];
    if (!piece) return next;

    delete next.pieces[move.from];

    if (move.ep && move.epCaptured) {
        delete next.pieces[move.epCaptured];
    }

    if (move.castle) {
        const homeRank = piece.color === 'w' ? '1' : '8';
        if (move.castle === 'k') {
            const rook = next.pieces[`h${homeRank}`];
            delete next.pieces[`h${homeRank}`];
            if (rook) next.pieces[`f${homeRank}`] = rook;
        } else {
            const rook = next.pieces[`a${homeRank}`];
            delete next.pieces[`a${homeRank}`];
            if (rook) next.pieces[`d${homeRank}`] = rook;
        }
    }

    next.pieces[move.to] = move.promotion
        ? { type: move.promotion, color: piece.color }
        : { type: piece.type, color: piece.color };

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

    next.ep = null;
    if (piece.type === 'p' && Math.abs(squareParts(move.to).rank - squareParts(move.from).rank) === 2) {
        const midRank = (squareParts(move.to).rank + squareParts(move.from).rank) / 2;
        next.ep = FILES[squareParts(move.from).file] + midRank;
    }

    if (piece.type === 'p' || move.capture) {
        next.halfmove = 0;
    } else {
        next.halfmove = state.halfmove + 1;
    }
    if (state.turn === 'b') next.fullmove = state.fullmove + 1;
    next.turn = OTHER[state.turn];
    return next;
}

export function getLegalMoves(state) {
    const result = [];
    for (const move of pseudoMoves(state, state.turn)) {
        const next = applyMove(state, move);
        if (!inCheck(next, state.turn)) result.push(move);
    }
    return result;
}

export function getLegalMovesFrom(state, from) {
    return getLegalMoves(state).filter(move => move.from === from);
}

// ===== Kurznotation (SAN) =====

export function moveToSan(state, move, lang = 'de') {
    const letters = SAN_LETTERS[lang] || SAN_LETTERS.de;
    const next = applyMove(state, move);
    const opponent = OTHER[move.color];

    let suffix = '';
    if (inCheck(next, opponent)) {
        suffix = getLegalMoves(next).length === 0 ? '#' : '+';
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
    const others = getLegalMoves(state).filter(m =>
        m.piece === move.piece &&
        m.to === move.to &&
        m.from !== move.from
    );
    const otherSquares = [...new Set(others.map(m => m.from))];
    if (otherSquares.length > 0) {
        const sameFile = otherSquares.some(sq => sq[0] === move.from[0]);
        const sameRank = otherSquares.some(sq => sq[1] === move.from[1]);
        if (!sameFile) disambig = move.from[0];
        else if (!sameRank) disambig = move.from[1];
        else disambig = move.from;
    }

    return `${letters[move.piece]}${disambig}${move.capture ? 'x' : ''}${move.to}${suffix}`;
}

// ===== Stellungsschlüssel & Spielstatus =====

export function positionKey(state) {
    const piecePart = Object.keys(state.pieces)
        .sort()
        .map(sq => `${sq}${state.pieces[sq].color}${state.pieces[sq].type}`)
        .join(',');
    const c = state.castling;
    const castlingPart = `${c.wK ? 1 : 0}${c.wQ ? 1 : 0}${c.bK ? 1 : 0}${c.bQ ? 1 : 0}`;
    const epPart = state.ep && getLegalMoves(state).some(m => m.ep) ? state.ep : '-';
    return `${piecePart}|${state.turn}|${castlingPart}|${epPart}`;
}

function isInsufficientMaterial(pieces) {
    let minorCount = 0;
    const bishopSquares = [];
    for (const [square, piece] of Object.entries(pieces)) {
        if (piece.type === 'k') continue;
        if (piece.type === 'p' || piece.type === 'r' || piece.type === 'q') return false;
        minorCount += 1;
        if (piece.type === 'b') {
            const { file, rank } = squareParts(square);
            bishopSquares.push((file + rank) % 2);
        }
    }
    if (minorCount <= 1) return true;
    if (bishopSquares.length === minorCount) {
        return new Set(bishopSquares).size === 1;
    }
    return false;
}

export function getGameStatus(state, options = {}) {
    const legal = getLegalMoves(state);
    const check = inCheck(state, state.turn);

    if (legal.length === 0) {
        if (check) {
            return {
                over: true,
                result: OTHER[state.turn],
                reason: 'checkmate',
                inCheck: true
            };
        }
        return {
            over: true,
            result: 'draw',
            reason: 'stalemate',
            inCheck: false
        };
    }

    if (state.halfmove >= 100) {
        return {
            over: true,
            result: 'draw',
            reason: 'fifty-move',
            inCheck: check
        };
    }

    if (isInsufficientMaterial(state.pieces)) {
        return {
            over: true,
            result: 'draw',
            reason: 'insufficient-material',
            inCheck: check
        };
    }

    if (options.threefold) {
        return {
            over: true,
            result: 'draw',
            reason: 'threefold',
            inCheck: check
        };
    }

    return {
        over: false,
        result: null,
        reason: null,
        inCheck: check
    };
}

export { FILES, OTHER, PROMOTION_PIECES };
