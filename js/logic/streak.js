// Sieges-Serien (Streak): aktuelle Serie aufeinanderfolgender Siege je Spieler (reine Logik)

import { getMatchSide } from './elo.js';

export const STREAK_MIN_DISPLAY = 3;

// matchHistory ist neueste-zuerst sortiert.
// - Sieg: Serie +1
// - Niederlage: Serie endet (0)
// - Remis: unterbricht die Serie nicht, zählt aber auch nicht hoch
export function getWinStreak(matchHistory, player) {
    if (!player) return 0;
    let streak = 0;
    for (const entry of (matchHistory || [])) {
        if (!entry || typeof entry.scoreP1 !== 'number') continue;
        const side = getMatchSide(entry, player);
        if (side === null) continue;
        const score = side === 1 ? entry.scoreP1 : 1 - entry.scoreP1;
        if (score === 1) {
            streak += 1;
        } else if (score === 0) {
            break;
        }
        // score === 0.5 (Remis): weder erhöhen noch abbrechen
    }
    return streak;
}

export function formatStreakBadge(streak) {
    const count = Math.floor(Number(streak) || 0);
    return count >= STREAK_MIN_DISPLAY ? `🔥 ${count}` : '';
}
