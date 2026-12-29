// Reine Historien-Logik (Zusammenführen, Filtern, Rückgängig machen beim Löschen)

function itemTimestamp(dateStr) {
    const ts = new Date(dateStr).getTime();
    return Number.isFinite(ts) ? ts : 0;
}

export function getTournamentCreatedAt(tour) {
    if (!tour) return '';
    if (tour.createdAt && !isNaN(new Date(tour.createdAt))) return tour.createdAt;
    if (tour.id && /^\d+$/.test(String(tour.id))) {
        const d = new Date(Number(tour.id));
        if (!isNaN(d)) return d.toISOString();
    }
    return '';
}

export function buildHistoryItems(matchHistory, tournamentHistory) {
    const items = [];
    (tournamentHistory || []).forEach(archived => {
        if (!archived) return;
        items.push({
            type: 'tournament',
            timestamp: itemTimestamp(getTournamentCreatedAt(archived)),
            archived
        });
    });
    (matchHistory || []).forEach(entry => {
        // Einzelne Turnierpartien werden über den Turnier-Eintrag angezeigt.
        if (!entry || entry.tournament) return;
        items.push({
            type: 'match',
            timestamp: itemTimestamp(entry.date),
            entry
        });
    });
    items.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    return items;
}

function matchInvolvesPlayer(entry, player) {
    if (!entry || !player) return false;
    if (entry.p1Id || entry.p2Id) {
        return entry.p1Id === player.id || entry.p2Id === player.id;
    }
    return entry.p1Name === player.name || entry.p2Name === player.name;
}

function tournamentInvolvesPlayer(archived, player) {
    if (!archived || !player) return false;
    if (Array.isArray(archived.players) &&
        archived.players.some(p => p && (p.id === player.id || p.name === player.name))) {
        return true;
    }
    if (Array.isArray(archived.rounds)) {
        return archived.rounds.some(round => (round || []).some(match => (
            match && (
                match.aId === player.id || match.bId === player.id ||
                match.aName === player.name || match.bName === player.name
            )
        )));
    }
    return false;
}

export function filterHistoryItems(items, filters = {}, player = null) {
    const {
        onlyTournaments = false,
        onlyRated = false,
        playerId = ''
    } = filters;
    const activePlayer = player && playerId && player.id === playerId ? player : null;

    return (items || []).filter(item => {
        if (!item) return false;
        if (onlyTournaments && item.type !== 'tournament') return false;

        if (onlyRated) {
            if (item.type === 'match') {
                if (item.entry.rated === false) return false;
            } else if (item.type === 'tournament') {
                if (item.archived.eloEnabled === false) return false;
            }
        }

        if (playerId) {
            if (item.type === 'tournament') {
                return tournamentInvolvesPlayer(item.archived, activePlayer);
            }
            return matchInvolvesPlayer(item.entry, activePlayer);
        }
        return true;
    });
}

function findLinkedPlayer(players, id, name) {
    if (!Array.isArray(players)) return null;
    if (id) {
        const byId = players.find(p => p && p.id === id);
        if (byId) return byId;
    }
    if (name) {
        const byName = players.find(p => p && p.name === name);
        if (byName) return byName;
    }
    return null;
}

function decrementStat(player, field) {
    if (!player) return;
    player[field] = Math.max(0, (player[field] || 0) - 1);
}

// Nimmt die in einem Historieneintrag gespeicherten Elo- und S/U/N-Änderungen zurück.
export function revertMatchEntry(entry, players) {
    if (!entry) return { p1: null, p2: null };
    const p1 = findLinkedPlayer(players, entry.p1Id, entry.p1Name);
    const p2 = findLinkedPlayer(players, entry.p2Id, entry.p2Name);

    const scoreP1 = entry.scoreP1;
    if (scoreP1 === 1) {
        decrementStat(p1, 'wins');
        decrementStat(p2, 'losses');
    } else if (scoreP1 === 0) {
        decrementStat(p2, 'wins');
        decrementStat(p1, 'losses');
    } else if (scoreP1 === 0.5) {
        decrementStat(p1, 'draws');
        decrementStat(p2, 'draws');
    }

    if (entry.rated !== false) {
        if (p1 && typeof entry.diff1 === 'number' && Number.isFinite(entry.diff1)) {
            p1.elo = Math.max(100, (p1.elo || 0) - entry.diff1);
        }
        if (p2 && typeof entry.diff2 === 'number' && Number.isFinite(entry.diff2)) {
            p2.elo = Math.max(100, (p2.elo || 0) - entry.diff2);
        }
    }

    return { p1, p2 };
}
