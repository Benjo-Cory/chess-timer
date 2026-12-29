// Nachbesprechung: Zeit-Analyse pro Zug (reine Logik, ohne DOM)

// moveLog: [{ player: 1|2, moveNumber, seconds }] in chronologischer Reihenfolge
export function analyzeMoveLog(moveLog) {
    const entries = Array.isArray(moveLog)
        ? moveLog.filter(e => e && (e.player === 1 || e.player === 2) &&
            typeof e.seconds === 'number' && Number.isFinite(e.seconds) && e.seconds >= 0)
        : [];

    const players = {
        1: { count: 0, totalSeconds: 0, averageSeconds: null },
        2: { count: 0, totalSeconds: 0, averageSeconds: null }
    };

    let longest = null;
    entries.forEach((entry, index) => {
        const stats = players[entry.player];
        stats.count += 1;
        stats.totalSeconds += entry.seconds;
        if (!longest || entry.seconds > longest.seconds) {
            longest = {
                slot: entry.player,
                moveNumber: entry.moveNumber || stats.count,
                globalMoveNumber: index + 1,
                seconds: entry.seconds
            };
        }
    });

    [1, 2].forEach(slot => {
        const stats = players[slot];
        if (stats.count > 0) {
            stats.averageSeconds = stats.totalSeconds / stats.count;
        }
    });

    const candidates = [1, 2].filter(slot => players[slot].count > 0);
    let fastest = null;
    if (candidates.length > 0) {
        let bestAvg = Math.min(...candidates.map(slot => players[slot].averageSeconds));
        const tied = candidates.filter(slot => Math.abs(players[slot].averageSeconds - bestAvg) < 0.01);
        fastest = {
            slots: tied,
            averageSeconds: bestAvg
        };
    }

    return {
        totalMoves: entries.length,
        players,
        fastest,
        longest
    };
}

// Zerlegt Sekunden in Minuten/Sekunden für Anzeigen wie "1 Min 42 Sek"
export function formatMoveDurationParts(seconds) {
    const totalSeconds = Math.max(0, Math.round(Number(seconds) || 0));
    return {
        totalSeconds,
        minutes: Math.floor(totalSeconds / 60),
        seconds: totalSeconds % 60
    };
}
