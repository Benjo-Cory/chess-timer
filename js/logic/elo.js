// Reine Elo- und Verlaufslogik (ohne DOM/localStorage, direkt in Node testbar)

export const ELO_K = 32;
export const ELO_MIN = 100;

export function calculateNewElo(ratingA, ratingB, scoreA, k = ELO_K) {
    const expectedA = 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
    const newRating = Math.round(ratingA + k * (scoreA - expectedA));
    return Math.max(ELO_MIN, newRating);
}

export function getMatchSide(entry, player) {
    if (!entry || !player) return null;
    if (entry.p1Id || entry.p2Id) {
        if (entry.p1Id === player.id) return 1;
        if (entry.p2Id === player.id) return 2;
        return null;
    }
    if (entry.p1Name === player.name) return 1;
    if (entry.p2Name === player.name) return 2;
    return null;
}

function entryTimestamp(entry) {
    const ts = new Date(entry && entry.date).getTime();
    return Number.isFinite(ts) ? ts : null;
}

export function getPlayerRatedMatches(matchHistory, player, options = {}) {
    const { since = null, until = null } = options;
    const matches = [];
    (matchHistory || []).forEach(entry => {
        if (!entry || entry.rated === false) return;
        const side = getMatchSide(entry, player);
        if (side === null) return;
        if (since !== null || until !== null) {
            const ts = entryTimestamp(entry);
            if (ts === null) return;
            if (since !== null && ts < since) return;
            if (until !== null && ts > until) return;
        }
        matches.push({ entry, side });
    });
    return matches;
}

// matchHistory ist neueste-zuerst sortiert. Für den Verlauf wird vom aktuellen
// Elo rückwärts über die gespeicherten Diffs gerechnet; das bleibt auch nach
// dem Löschen einzelner Historieneinträge konsistent.
export function getEloSeriesFromHistory(matchHistory, player, options = {}) {
    const { limit = 20, since = null, until = null } = options;
    let matches = getPlayerRatedMatches(matchHistory, player, { since, until });
    if (Number.isFinite(limit) && limit > 0) {
        matches = matches.slice(0, limit);
    }
    if (matches.length === 0) return [];

    const series = new Array(matches.length);
    let eloAfter = Number.isFinite(player.elo) ? player.elo : 300;

    for (let i = 0; i < matches.length; i++) {
        const { entry, side } = matches[i];
        const diffRaw = side === 1 ? entry.diff1 : entry.diff2;
        const stored = side === 1 ? entry.elo1After : entry.elo2After;
        const hasDiff = typeof diffRaw === 'number' && Number.isFinite(diffRaw);
        if (!hasDiff && typeof stored === 'number' && Number.isFinite(stored)) {
            eloAfter = stored;
            series[i] = eloAfter;
        } else {
            series[i] = eloAfter;
            eloAfter = eloAfter - (hasDiff ? diffRaw : 0);
        }
    }

    return series.reverse();
}
