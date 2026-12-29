// Reine Turnierlogik (K.-o.-Baum, Round-Robin, Tabellen, Umbenennen)

export function isKnockout(t) {
    return Boolean(t && t.format === 'knockout');
}

export function nextPowerOfTwo(n) {
    let size = 1;
    while (size < n) size *= 2;
    return size;
}

export function getSeedOrder(size) {
    let order = [1, 2];
    while (order.length < size) {
        const sum = order.length * 2 + 1;
        const next = [];
        order.forEach(seed => {
            next.push(seed);
            next.push(sum - seed);
        });
        order = next;
    }
    return order;
}

export function getMatchWinner(match) {
    if (!match || !match.result) return null;
    const id = match.result === 'a' ? match.aId : match.result === 'b' ? match.bId : null;
    const name = match.result === 'a' ? match.aName : match.result === 'b' ? match.bName : null;
    return id ? { id, name } : null;
}

export function propagateKnockoutWinners(t) {
    if (!isKnockout(t) || !t.rounds) return;
    for (let r = 1; r < t.rounds.length; r++) {
        const prev = t.rounds[r - 1];
        const curr = t.rounds[r];
        curr.forEach((match, idx) => {
            const srcA = prev[idx * 2];
            const srcB = prev[idx * 2 + 1];
            const winnerA = srcA && srcA.result ? getMatchWinner(srcA) : null;
            const winnerB = srcB && srcB.result ? getMatchWinner(srcB) : null;
            match.aId = winnerA ? winnerA.id : null;
            match.aName = winnerA ? winnerA.name : null;
            match.bId = winnerB ? winnerB.id : null;
            match.bName = winnerB ? winnerB.name : null;
        });
    }
}

export function generateKnockout(selectedPlayers, players = []) {
    const n = selectedPlayers.length;
    const size = nextPowerOfTwo(n);
    const totalRounds = Math.log2(size);
    const ratingsById = new Map();
    [...(players || []), ...(selectedPlayers || [])].forEach(p => {
        if (p && p.id && Number.isFinite(p.elo)) ratingsById.set(p.id, p.elo);
    });
    const seeded = [...selectedPlayers].sort((a, b) => {
        const pa = ratingsById.get(a.id) ?? a.elo ?? 0;
        const pb = ratingsById.get(b.id) ?? b.elo ?? 0;
        return pb - pa || String(a.name || '').localeCompare(String(b.name || ''));
    });
    const slotOrder = getSeedOrder(size);
    const slots = slotOrder.map(seed => (seed <= n ? seeded[seed - 1] : null));
    const rounds = [];
    let counter = 1;

    const first = [];
    for (let i = 0; i < size; i += 2) {
        const a = slots[i];
        const b = slots[i + 1];
        const match = {
            id: `m${counter++}`,
            round: 1,
            aId: a ? a.id : null,
            aName: a ? a.name : null,
            bId: b ? b.id : null,
            bName: b ? b.name : null,
            result: null,
            diffA: 0,
            diffB: 0,
            isBye: !a || !b
        };
        if (match.isBye) {
            match.result = a ? 'a' : 'b';
            match.auto = true;
        }
        first.push(match);
    }
    rounds.push(first);

    let prevCount = first.length;
    for (let r = 2; r <= totalRounds; r++) {
        const count = prevCount / 2;
        const round = [];
        for (let i = 0; i < count; i++) {
            round.push({
                id: `m${counter++}`,
                round: r,
                aId: null,
                aName: null,
                bId: null,
                bName: null,
                result: null,
                diffA: 0,
                diffB: 0,
                isBye: false
            });
        }
        rounds.push(round);
        prevCount = count;
    }

    propagateKnockoutWinners({ format: 'knockout', rounds });
    return rounds;
}

export function getKnockoutChampion(t) {
    if (!isKnockout(t) || !t.rounds || !t.rounds.length) return null;
    const finalRound = t.rounds[t.rounds.length - 1];
    const finalMatch = finalRound && finalRound[0];
    if (!finalMatch || !finalMatch.result) return null;
    return getMatchWinner(finalMatch);
}

export function generateRoundRobin(selectedPlayers) {
    const list = selectedPlayers.map(p => ({ id: p.id, name: p.name }));
    if (list.length % 2 === 1) list.push(null);
    const n = list.length;
    const rounds = [];

    for (let r = 0; r < n - 1; r++) {
        const pairs = [];
        for (let i = 0; i < n / 2; i++) {
            const a = list[i];
            const b = list[n - 1 - i];
            if (a && b) {
                pairs.push({
                    aId: a.id,
                    bId: b.id,
                    aName: a.name,
                    bName: b.name,
                    result: null,
                    diffA: 0,
                    diffB: 0
                });
            }
        }
        rounds.push(pairs);
        if (n > 2) {
            list.splice(1, 0, list.pop());
        }
    }

    let counter = 1;
    rounds.forEach((round, roundIdx) => {
        round.forEach(match => {
            match.id = `m${counter++}`;
            match.round = roundIdx + 1;
        });
    });

    return rounds;
}

export function computeTournamentStandings(t) {
    const players = Array.isArray(t && t.players) ? t.players : [];
    const rounds = Array.isArray(t && t.rounds) ? t.rounds : [];
    const stats = players.map(p => ({
        id: p.id,
        name: p.name,
        wins: 0,
        draws: 0,
        losses: 0,
        points: 0,
        eloDiff: 0,
        buchholz: 0
    }));
    const byId = new Map(stats.map(s => [s.id, s]));
    const matches = [];
    let allDone = true;

    rounds.forEach(round => {
        (round || []).forEach(match => {
            if (!match || match.isBye) return;
            matches.push(match);
            if (!match.result) {
                allDone = false;
                return;
            }
            const a = byId.get(match.aId);
            const b = byId.get(match.bId);
            if (!a || !b) return;
            if (match.result === 'a') {
                a.wins++;
                b.losses++;
                a.points += 1;
            } else if (match.result === 'b') {
                b.wins++;
                a.losses++;
                b.points += 1;
            } else {
                a.draws++;
                b.draws++;
                a.points += 0.5;
                b.points += 0.5;
            }
            a.eloDiff += match.diffA || 0;
            b.eloDiff += match.diffB || 0;
        });
    });

    matches.forEach(match => {
        if (!match.result) return;
        const a = byId.get(match.aId);
        const b = byId.get(match.bId);
        if (!a || !b) return;
        a.buchholz += b.points;
        b.buchholz += a.points;
    });

    stats.sort((x, y) =>
        y.points - x.points ||
        y.buchholz - x.buchholz ||
        y.wins - x.wins ||
        x.name.localeCompare(y.name)
    );

    return { stats, allDone };
}

export function getTournamentWinner(t) {
    if (!t) return null;
    if (isKnockout(t)) return getKnockoutChampion(t);
    const { stats, allDone } = computeTournamentStandings(t);
    return allDone && stats.length ? stats[0] : null;
}

export function findTournamentMatch(t, matchId) {
    if (!t || !Array.isArray(t.rounds)) return null;
    for (const round of t.rounds) {
        const found = (round || []).find(m => m && m.id === matchId);
        if (found) return found;
    }
    return null;
}

export function getArchivedMatch(t, matchId) {
    return findTournamentMatch(t, matchId);
}

export function renamePlayerInTournament(tour, playerId, newName) {
    if (!tour) return;
    if (Array.isArray(tour.players)) {
        tour.players.forEach(p => {
            if (p.id === playerId) p.name = newName;
        });
    }
    if (Array.isArray(tour.rounds)) {
        tour.rounds.forEach(round => {
            (round || []).forEach(match => {
                if (!match) return;
                if (match.aId === playerId) match.aName = newName;
                if (match.bId === playerId) match.bName = newName;
            });
        });
    }
}
